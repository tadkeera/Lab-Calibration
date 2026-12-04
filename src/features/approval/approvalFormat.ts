import type {
  ApprovalAction,
  OfficialDecision,
  SubmissionDetails,
  TechnicalReview,
} from '@/domain/calibration/types';
import type { Tone } from '@/theme/tokens';

/** Presentation helpers of the review and approval workflow. */

export function officialDecisionTone(decision: OfficialDecision): Tone {
  switch (decision) {
    case 'OFFICIAL_PASS':
      return 'success';
    case 'OFFICIAL_FAIL':
      return 'danger';
    case 'PROVISIONAL':
      return 'warning';
    case 'NONE':
      return 'neutral';
  }
}

export function actionTone(action: ApprovalAction): Tone {
  switch (action) {
    case 'APPROVE':
      return 'success';
    case 'REJECT':
      return 'danger';
    case 'REQUEST_CORRECTION':
      return 'warning';
    case 'REVIEW':
      return 'info';
    case 'SUBMIT':
    case 'RESUBMIT':
      return 'neutral';
  }
}

export function isTechnicalReview(
  details: SubmissionDetails | TechnicalReview | null,
): details is TechnicalReview {
  return details !== null && 'checklist' in details;
}

export function isSubmission(
  details: SubmissionDetails | TechnicalReview | null,
): details is SubmissionDetails {
  return details !== null && 'rawDataArchiveLocation' in details;
}
