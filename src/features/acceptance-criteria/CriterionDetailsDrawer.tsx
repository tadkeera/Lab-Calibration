import { Alert, Button, Descriptions, Drawer, Empty, Space, Timeline, Typography } from 'antd';
import {
  EditOutlined,
  FileTextOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ProvenanceTrail } from '@/components/data-display/ProvenanceTrail';
import { CriterionStatusTag, OriginTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDateTime } from '@/core/utils/format';
import { getAmbiguity } from '@/domain/criteria/ambiguityRegister';
import { pickText } from '@/domain/shared/localized';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { ReferenceDocument } from '@/domain/reference-documents/types';
import { formatCriterionLimit, unitLabel } from './criteriaFormat';
import { useCriterionAuditEvents, useCriterionRevisions } from './useCriteriaData';
import { openAttachment } from '@/features/attachments/openAttachment';
import { toErrorMessage } from '@/domain/shared/errors';
import { App } from 'antd';

const { Text, Paragraph } = Typography;

export interface CriterionDetailsDrawerProps {
  criterion: AcceptanceCriterion | null;
  open: boolean;
  documents: ReferenceDocument[];
  canConfigure: boolean;
  canApprove: boolean;
  onClose: () => void;
  onRevise: (criterion: AcceptanceCriterion) => void;
  onApprove: (criterion: AcceptanceCriterion) => void;
  onWithdraw: (criterion: AcceptanceCriterion) => void;
}

export function CriterionDetailsDrawer({
  criterion,
  open,
  documents,
  canConfigure,
  canApprove,
  onClose,
  onRevise,
  onApprove,
  onWithdraw,
}: CriterionDetailsDrawerProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const revisions = useCriterionRevisions(criterion?.code);
  const revisionIds = (revisions ?? []).map((revision) => revision.id);
  const events = useCriterionAuditEvents(revisionIds);

  if (!criterion) {
    return <Drawer open={open} onClose={onClose} width={760} />;
  }

  const sourceDocument = documents.find((document) => document.id === criterion.sourceDocumentId);
  const sourceFileAttached = Boolean(sourceDocument?.attachmentId);
  const ambiguities = criterion.ambiguityRefs
    .map((id) => getAmbiguity(id))
    .filter((entry) => entry !== undefined);
  const isSuperseded = criterion.approvalStatus === 'SUPERSEDED';

  const handleOpenSource = async (mode: 'open' | 'download') => {
    if (!sourceDocument?.attachmentId) return;
    try {
      await openAttachment(sourceDocument.attachmentId, mode);
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={780}
      title={
        <Space wrap size={8}>
          <Text code>{criterion.code}</Text>
          <Text type="secondary">{t('criteria.revision', { revision: criterion.revision })}</Text>
          <CriterionStatusTag status={criterion.approvalStatus} />
        </Space>
      }
      extra={
        <Space>
          {canConfigure ? (
            <Button
              icon={<EditOutlined />}
              disabled={isSuperseded}
              onClick={() => onRevise(criterion)}
            >
              {t('criteria.actions.revise')}
            </Button>
          ) : null}
          {canApprove && criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL' ? (
            <Button
              type="primary"
              icon={<SafetyCertificateOutlined />}
              onClick={() => onApprove(criterion)}
            >
              {t('criteria.actions.approve')}
            </Button>
          ) : null}
          {canApprove && criterion.approvalStatus === 'APPROVED' ? (
            <Button icon={<UndoOutlined />} onClick={() => onWithdraw(criterion)}>
              {t('criteria.actions.withdraw')}
            </Button>
          ) : null}
        </Space>
      }
    >
      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        {criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL' ? (
          <Alert
            type="warning"
            showIcon
            message={t('criteria.alerts.pendingTitle')}
            description={t('criteria.alerts.pendingDescription')}
          />
        ) : null}
        {criterion.approvalStatus === 'NOT_CONFIGURED' ? (
          <Alert
            type="info"
            showIcon
            message={t('criteria.alerts.notConfiguredTitle')}
            description={t('criteria.alerts.notConfiguredDescription')}
          />
        ) : null}
        {isSuperseded ? (
          <Alert
            type="info"
            showIcon
            message={t('criteria.alerts.supersededTitle')}
            description={t('criteria.alerts.supersededDescription')}
          />
        ) : null}

        <section>
          <Typography.Title level={5} style={{ marginTop: 0 }}>
            {t('criteria.provenance.title')}
          </Typography.Title>
          <ProvenanceTrail
            criterion={criterion}
            sourceFileAttached={sourceFileAttached}
            sourceAction={
              sourceFileAttached ? (
                <Space size={8} style={{ marginTop: 6 }}>
                  <Button
                    size="small"
                    icon={<FileTextOutlined />}
                    onClick={() => void handleOpenSource('open')}
                  >
                    {t('common.open')}
                  </Button>
                  <Button size="small" onClick={() => void handleOpenSource('download')}>
                    {t('common.download')}
                  </Button>
                </Space>
              ) : null
            }
          />
        </section>

        <section>
          <Typography.Title level={5}>{t('criteria.sections.requirement')}</Typography.Title>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('common.test')}>
              {criterion.testCode} — {pickText(getTestDefinition(criterion.testCode).name, lang)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.parameter')}>
              {pickText(criterion.parameter, lang)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.description')}>
              {pickText(criterion.description, lang)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.limit')}>
              <Text strong className="tabular-nums">
                {formatCriterionLimit(criterion, lang, t)}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('common.operator')}>
              {criterion.operator ? t(`criteria.operator.${criterion.operator}`) : '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.evaluationMode')}>
              {t(`criteria.evaluation.${criterion.evaluationMode}`)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.unit')}>
              {unitLabel(criterion.unit, lang)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.scope')}>
              {t(`criteria.scope.${criterion.scope}`)}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.class')}>
              {t(`criteria.class.${criterion.criterionClass}`)}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.mandatory')}>
              {criterion.mandatory ? t('common.yes') : t('common.no')}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.origin')}>
              <OriginTag origin={criterion.origin} />
            </Descriptions.Item>
          </Descriptions>
        </section>

        <section>
          <Typography.Title level={5}>{t('criteria.sections.source')}</Typography.Title>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('criteria.sourceDocument')}>
              {criterion.sourceDocumentTitle}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.sourceRevision')}>
              {criterion.sourceRevision}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.sourcePages')}>
              {criterion.sourcePages}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.sourceSection')}>
              {criterion.sourceSection || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.transcription')}>
              {criterion.transcriptionDocumentId
                ? `${criterion.transcriptionDocumentId} ${criterion.transcriptionSection ?? ''}`
                : '—'}
            </Descriptions.Item>
          </Descriptions>
          <Paragraph
            style={{
              marginTop: 12,
              padding: '12px 14px',
              borderInlineStart: '3px solid #3e7c78',
              background: 'rgba(62, 124, 120, 0.08)',
              borderRadius: 6,
              whiteSpace: 'pre-wrap',
            }}
          >
            <Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>
              {t('criteria.sourceQuote')}
            </Text>
            {criterion.sourceQuote}
          </Paragraph>
        </section>

        {ambiguities.length > 0 ? (
          <section>
            <Typography.Title level={5}>{t('criteria.sections.ambiguities')}</Typography.Title>
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              {ambiguities.map((entry) => (
                <Alert
                  key={entry.id}
                  type="warning"
                  showIcon
                  message={`${entry.id} — ${pickText(entry.title, lang)}`}
                  description={
                    <>
                      <div>{pickText(entry.summary, lang)}</div>
                      <div style={{ marginTop: 6 }}>
                        <Text strong>{t('criteria.decisionRequired')}: </Text>
                        {pickText(entry.decisionRequired, lang)}
                      </div>
                    </>
                  }
                />
              ))}
            </Space>
          </section>
        ) : null}

        <section>
          <Typography.Title level={5}>{t('criteria.sections.approval')}</Typography.Title>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('common.status')}>
              <CriterionStatusTag status={criterion.approvalStatus} />
            </Descriptions.Item>
            <Descriptions.Item label={t('common.approvedBy')}>
              {criterion.approvedByName ?? '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.approvalDate')}>
              {formatDateTime(criterion.approvalDate)}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.approvalNote')}>
              {criterion.approvalNote ?? '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.effectiveFrom')}>
              {formatDateTime(criterion.effectiveFrom)}
            </Descriptions.Item>
            <Descriptions.Item label={t('criteria.effectiveTo')}>
              {formatDateTime(criterion.effectiveTo)}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.notes')}>
              {criterion.notes || '—'}
            </Descriptions.Item>
          </Descriptions>
        </section>

        <section>
          <Typography.Title level={5}>
            <HistoryOutlined /> {t('criteria.sections.history')}
          </Typography.Title>
          {revisions && revisions.length > 0 ? (
            <Timeline
              items={revisions.map((revision) => ({
                key: revision.id,
                color: revision.id === criterion.id ? 'blue' : 'gray',
                children: (
                  <div>
                    <Text strong>{t('criteria.revision', { revision: revision.revision })}</Text>{' '}
                    <CriterionStatusTag status={revision.approvalStatus} />
                    <div style={{ fontSize: 12.5 }}>
                      {formatDateTime(revision.createdAt)} · {revision.createdByName}
                    </div>
                    <div style={{ fontSize: 13 }} className="tabular-nums">
                      {formatCriterionLimit(revision, lang, t)}
                    </div>
                  </div>
                ),
              }))}
            />
          ) : (
            <Empty description={t('common.noData')} />
          )}
        </section>

        <section>
          <Typography.Title level={5}>{t('criteria.sections.audit')}</Typography.Title>
          {events && events.length > 0 ? (
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {events.map((event) => (
                <li key={event.id} style={{ marginBottom: 8 }}>
                  <Text strong>{t(`audit.actions.${event.action}`)}</Text>{' '}
                  <Text type="secondary">
                    {formatDateTime(event.timestamp)} · {event.userName} (
                    {t(`roles.${event.userRole}`)})
                  </Text>
                  {event.reason ? <div style={{ fontSize: 13 }}>{event.reason}</div> : null}
                </li>
              ))}
            </ul>
          ) : (
            <Empty description={t('common.noData')} />
          )}
        </section>
      </Space>
    </Drawer>
  );
}
