import type { ReactNode } from 'react';
import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  FileTextOutlined,
  HistoryOutlined,
  InfoCircleFilled,
  MinusCircleFilled,
  QuestionCircleFilled,
  UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { TestDecision } from '@/domain/calibration/types';
import type { CriterionApprovalStatus, CriterionOrigin } from '@/domain/criteria/types';
import type { MethodStatus } from '@/domain/methods/types';
import type { DocumentStatus } from '@/domain/reference-documents/types';
import type { Tone } from '@/theme/tokens';
import { StatusTag } from './StatusTag';

function tag(tone: Tone, label: string, icon: ReactNode) {
  return <StatusTag tone={tone} label={label} icon={icon} />;
}

export function CriterionStatusTag({ status }: { status: CriterionApprovalStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'APPROVED':
      return tag('success', t('criteria.status.APPROVED'), <CheckCircleFilled />);
    case 'PENDING_TECHNICAL_APPROVAL':
      return tag('warning', t('criteria.status.PENDING_TECHNICAL_APPROVAL'), <ClockCircleFilled />);
    case 'NOT_CONFIGURED':
      return tag('neutral', t('criteria.status.NOT_CONFIGURED'), <MinusCircleFilled />);
    case 'SUPERSEDED':
      return tag('neutral', t('criteria.status.SUPERSEDED'), <HistoryOutlined />);
  }
}

export function DecisionTag({ decision }: { decision: TestDecision }) {
  const { t } = useTranslation();
  switch (decision) {
    case 'PASS':
      return tag('success', t('decision.PASS'), <CheckCircleFilled />);
    case 'FAIL':
      return tag('danger', t('decision.FAIL'), <CloseCircleFilled />);
    case 'PENDING_REVIEW':
      return tag('warning', t('decision.PENDING_REVIEW'), <ExclamationCircleFilled />);
    case 'NOT_EXECUTED':
      return tag('neutral', t('decision.NOT_EXECUTED'), <MinusCircleFilled />);
  }
}

export function DocumentStatusTag({ status }: { status: DocumentStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'APPROVED':
      return tag('success', t('documents.status.APPROVED'), <CheckCircleFilled />);
    case 'WORKING_TEMPLATE':
      return tag('warning', t('documents.status.WORKING_TEMPLATE'), <FileTextOutlined />);
    case 'DRAFT':
      return tag('info', t('documents.status.DRAFT'), <InfoCircleFilled />);
    case 'SUPERSEDED':
      return tag('neutral', t('documents.status.SUPERSEDED'), <HistoryOutlined />);
  }
}

export function MethodStatusTag({ status }: { status: MethodStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'APPROVED':
      return tag('success', t('methods.status.APPROVED'), <CheckCircleFilled />);
    case 'DRAFT':
      return tag('warning', t('methods.status.DRAFT'), <ClockCircleFilled />);
    case 'SUPERSEDED':
      return tag('neutral', t('methods.status.SUPERSEDED'), <HistoryOutlined />);
  }
}

export function OriginTag({ origin }: { origin: CriterionOrigin }) {
  const { t } = useTranslation();
  switch (origin) {
    case 'SOURCE_DOCUMENT':
      return tag('info', t('criteria.origin.SOURCE_DOCUMENT'), <FileTextOutlined />);
    case 'USER_SPECIFIED':
      return tag('neutral', t('criteria.origin.USER_SPECIFIED'), <UserOutlined />);
    case 'TECHNICAL_INTERPRETATION':
      return tag(
        'warning',
        t('criteria.origin.TECHNICAL_INTERPRETATION'),
        <QuestionCircleFilled />,
      );
    case 'PENDING_DECISION':
      return tag('danger', t('criteria.origin.PENDING_DECISION'), <ExclamationCircleFilled />);
  }
}
