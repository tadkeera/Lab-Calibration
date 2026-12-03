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
import type {
  ApprovalStatus,
  OverallStatus,
  SessionStatus,
  TestDecision,
  TestStatus,
} from '@/domain/calibration/types';
import type { CriterionApprovalStatus, CriterionOrigin } from '@/domain/criteria/types';
import type { CalibrationStatus, CompatibilityStatus, DeviceStatus } from '@/domain/devices/types';
import type { MethodStatus } from '@/domain/methods/types';
import type { DocumentStatus } from '@/domain/reference-documents/types';
import type { ReferenceEquipmentStatus } from '@/domain/reference-equipment/types';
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

export function DeviceStatusTag({ status }: { status: DeviceStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'ACTIVE':
      return tag('success', t('devices.status.ACTIVE'), <CheckCircleFilled />);
    case 'ARCHIVED':
      return tag('neutral', t('devices.status.ARCHIVED'), <HistoryOutlined />);
  }
}

export function CalibrationStatusTag({ status }: { status: CalibrationStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'NOT_CALIBRATED':
      return tag('neutral', t('devices.calibrationStatus.NOT_CALIBRATED'), <MinusCircleFilled />);
    case 'IN_PROGRESS':
      return tag('info', t('devices.calibrationStatus.IN_PROGRESS'), <ClockCircleFilled />);
    case 'PENDING_APPROVAL':
      return tag('warning', t('devices.calibrationStatus.PENDING_APPROVAL'), <ClockCircleFilled />);
    case 'CALIBRATED_PASS':
      return tag('success', t('devices.calibrationStatus.CALIBRATED_PASS'), <CheckCircleFilled />);
    case 'CALIBRATED_FAIL':
      return tag('danger', t('devices.calibrationStatus.CALIBRATED_FAIL'), <CloseCircleFilled />);
    case 'OVERDUE':
      return tag('danger', t('devices.calibrationStatus.OVERDUE'), <ExclamationCircleFilled />);
  }
}

export function CompatibilityStatusTag({ status }: { status: CompatibilityStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'UNVERIFIED':
      return tag('neutral', t('devices.compatibility.status.UNVERIFIED'), <MinusCircleFilled />);
    case 'REVIEW_REQUIRED':
      return tag(
        'warning',
        t('devices.compatibility.status.REVIEW_REQUIRED'),
        <ExclamationCircleFilled />,
      );
    case 'VERIFIED':
      return tag('success', t('devices.compatibility.status.VERIFIED'), <CheckCircleFilled />);
    case 'NOT_COMPATIBLE':
      return tag('danger', t('devices.compatibility.status.NOT_COMPATIBLE'), <CloseCircleFilled />);
  }
}

export function SessionStatusTag({ status }: { status: SessionStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'DRAFT':
      return tag('neutral', t('sessions.status.DRAFT'), <FileTextOutlined />);
    case 'IN_PROGRESS':
      return tag('info', t('sessions.status.IN_PROGRESS'), <ClockCircleFilled />);
    case 'CALCULATED':
      return tag('info', t('sessions.status.CALCULATED'), <InfoCircleFilled />);
    case 'SUBMITTED':
      return tag('info', t('sessions.status.SUBMITTED'), <ClockCircleFilled />);
    case 'UNDER_REVIEW':
      return tag('warning', t('sessions.status.UNDER_REVIEW'), <ClockCircleFilled />);
    case 'APPROVED':
      return tag('success', t('sessions.status.APPROVED'), <CheckCircleFilled />);
    case 'REJECTED':
      return tag('danger', t('sessions.status.REJECTED'), <CloseCircleFilled />);
    case 'CORRECTION_REQUESTED':
      return tag('warning', t('sessions.status.CORRECTION_REQUESTED'), <ExclamationCircleFilled />);
    case 'SUPERSEDED':
      return tag('neutral', t('sessions.status.SUPERSEDED'), <HistoryOutlined />);
    case 'CANCELLED':
      return tag('neutral', t('sessions.status.CANCELLED'), <MinusCircleFilled />);
  }
}

export function ApprovalStatusTag({ status }: { status: ApprovalStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'NOT_SUBMITTED':
      return tag('neutral', t('sessions.approvalStatus.NOT_SUBMITTED'), <MinusCircleFilled />);
    case 'PENDING':
      return tag('warning', t('sessions.approvalStatus.PENDING'), <ClockCircleFilled />);
    case 'APPROVED':
      return tag('success', t('sessions.approvalStatus.APPROVED'), <CheckCircleFilled />);
    case 'REJECTED':
      return tag('danger', t('sessions.approvalStatus.REJECTED'), <CloseCircleFilled />);
    case 'CORRECTION_REQUESTED':
      return tag(
        'warning',
        t('sessions.approvalStatus.CORRECTION_REQUESTED'),
        <ExclamationCircleFilled />,
      );
  }
}

export function OverallStatusTag({ status }: { status: OverallStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'NOT_EVALUATED':
      return tag('neutral', t('sessions.overallStatus.NOT_EVALUATED'), <MinusCircleFilled />);
    case 'PASS':
      return tag('success', t('sessions.overallStatus.PASS'), <CheckCircleFilled />);
    case 'FAIL':
      return tag('danger', t('sessions.overallStatus.FAIL'), <CloseCircleFilled />);
    case 'PENDING_REVIEW':
      return tag(
        'warning',
        t('sessions.overallStatus.PENDING_REVIEW'),
        <ExclamationCircleFilled />,
      );
  }
}

export function TestStatusTag({ status }: { status: TestStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'NOT_STARTED':
      return tag('neutral', t('sessions.testStatus.NOT_STARTED'), <MinusCircleFilled />);
    case 'IN_PROGRESS':
      return tag('info', t('sessions.testStatus.IN_PROGRESS'), <ClockCircleFilled />);
    case 'CALCULATED':
      return tag('info', t('sessions.testStatus.CALCULATED'), <InfoCircleFilled />);
    case 'REVIEWED':
      return tag('success', t('sessions.testStatus.REVIEWED'), <CheckCircleFilled />);
  }
}

export function ReferenceEquipmentStatusTag({ status }: { status: ReferenceEquipmentStatus }) {
  const { t } = useTranslation();
  switch (status) {
    case 'VALID':
      return tag('success', t('referenceEquipment.status.VALID'), <CheckCircleFilled />);
    case 'EXPIRED':
      return tag('danger', t('referenceEquipment.status.EXPIRED'), <ExclamationCircleFilled />);
    case 'OUT_OF_SERVICE':
      return tag('neutral', t('referenceEquipment.status.OUT_OF_SERVICE'), <MinusCircleFilled />);
  }
}
