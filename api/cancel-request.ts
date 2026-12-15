import type { VercelRequest, VercelResponse } from '@vercel/node';

import type { CancelRequestResponse } from '../types/database';
import { requireAuthenticatedUser } from './_lib/auth';
import {
  applyCors,
  handleRouteError,
  HttpError,
  parseJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http';
import { getSupabaseAdmin } from './_lib/supabaseAdmin';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUIREMENTS_BUCKET = 'requirements';

interface RequestSnapshotRow {
  id: string;
  resident_id: string | null;
  barangay_id: string | null;
  document_type_id: string;
  status: string;
  payment_status: string;
  payment_proof_path: string | null;
  pickup_slot_id: string | null;
  document_type: { name: string } | null;
  attachments: { id: string; storage_path: string }[] | null;
}

/**
 * POST /api/cancel-request
 *
 * Allows a signed-in resident to cancel their own document request ONLY while
 * its status is still `pending` (Submitted) and payment has not been verified.
 * Deletes the request row atomically, cleans up uploaded Storage files, and
 * records an immutable `request_cancelled` entry in `audit_logs`.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (applyCors(req, res, ['POST', 'OPTIONS'])) {
    return;
  }

  try {
    requireMethod(req, 'POST');
    const caller = await requireAuthenticatedUser(req);
    const body = parseJsonBody<{ requestId?: unknown }>(req);

    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    if (!UUID_PATTERN.test(requestId)) {
      throw new HttpError(400, 'invalid_request_id', 'Invalid document request ID.');
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: rawRequest, error: fetchError } = await supabaseAdmin
      .from('requests')
      .select(
        `
        id,
        resident_id,
        barangay_id,
        document_type_id,
        status,
        payment_status,
        payment_proof_path,
        pickup_slot_id,
        document_type:document_types!requests_document_type_id_fkey(name),
        attachments:request_attachments(id, storage_path)
      `
      )
      .eq('id', requestId)
      .maybeSingle();

    if (fetchError) {
      throw new HttpError(500, 'request_lookup_failed', 'Unable to inspect document request.');
    }

    const target = rawRequest as unknown as RequestSnapshotRow | null;
    if (!target) {
      throw new HttpError(404, 'request_not_found', 'Document request not found.');
    }

    if (target.resident_id !== caller.userId) {
      throw new HttpError(
        403,
        'forbidden',
        'You can only cancel your own document requests.'
      );
    }

    if (target.status !== 'pending') {
      throw new HttpError(
        409,
        'request_not_cancellable',
        'Only submitted requests that have not entered review yet can be cancelled.'
      );
    }

    if (target.payment_status === 'verified') {
      throw new HttpError(
        409,
        'payment_already_verified',
        'This request already has a verified payment and cannot be cancelled online. Please contact your Barangay Hall.'
      );
    }

    // Atomically delete only while still owned by caller and still `pending`.
    const { data: deletedRow, error: deleteError } = await supabaseAdmin
      .from('requests')
      .delete()
      .eq('id', requestId)
      .eq('resident_id', caller.userId)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (deleteError) {
      throw new HttpError(500, 'cancel_request_failed', 'Unable to cancel this request.');
    }

    if (!deletedRow) {
      throw new HttpError(
        409,
        'request_not_cancellable',
        'Only submitted requests that have not entered review yet can be cancelled.'
      );
    }

    // Best-effort cleanup of uploaded requirement attachments and payment proofs.
    const paths = new Set<string>();
    for (const att of target.attachments ?? []) {
      if (att.storage_path) {
        paths.add(att.storage_path);
      }
    }
    if (target.payment_proof_path) {
      paths.add(target.payment_proof_path);
    }

    const uniquePaths = Array.from(paths);
    let deletedAttachmentsCount = 0;
    if (uniquePaths.length > 0) {
      const { error: storageError } = await supabaseAdmin.storage
        .from(REQUIREMENTS_BUCKET)
        .remove(uniquePaths);

      if (storageError) {
        console.error('[DocuDash cancel-request] Storage cleanup warning:', {
          requestId,
          count: uniquePaths.length,
          message: storageError.message,
        });
      } else {
        deletedAttachmentsCount = uniquePaths.length;
      }
    }

    const { error: auditError } = await supabaseAdmin.from('audit_logs').insert({
      actor_id: caller.userId,
      barangay_id: target.barangay_id,
      action: 'request_cancelled',
      request_id: requestId,
      metadata: {
        ...(target.barangay_id ? { barangay_id: target.barangay_id } : {}),
        document_type_id: target.document_type_id,
        document_type_name: target.document_type?.name ?? null,
        previous_status: 'pending',
        deleted_attachments_count: deletedAttachmentsCount,
      },
    });

    if (auditError) {
      console.error('[DocuDash cancel-request] Audit insert warning:', {
        requestId,
        code: auditError.code,
        message: auditError.message,
      });
    }

    const response: CancelRequestResponse = {
      ok: true,
      requestId,
      deletedAttachmentsCount,
    };

    sendJson(res, 200, response);
  } catch (error) {
    handleRouteError(res, error);
  }
}
