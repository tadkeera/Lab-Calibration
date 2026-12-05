import { useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Input, Row, Select, Space, Switch, Tabs, Tooltip } from 'antd';
import { PlusOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard } from '@/components/data-display/StatCard';
import { TEST_CODES, getTestDefinition } from '@/domain/calibration/testDefinitions';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { hasPermission } from '@/domain/shared/requirePermission';
import { pickText } from '@/domain/shared/localized';
import { useLanguage } from '@/core/i18n/useLanguage';
import { CriteriaTable } from './CriteriaTable';
import { CriterionApprovalModal } from './CriterionApprovalModal';
import { CriterionDetailsDrawer } from './CriterionDetailsDrawer';
import { CriterionFormModal } from './CriterionFormModal';
import { MethodsTab } from './MethodsTab';
import { SourceDocumentsTab } from './SourceDocumentsTab';
import {
  useCalibrationMethods,
  useCurrentCriteria,
  useReferenceDocuments,
  useSupersededCriteria,
} from './useCriteriaData';
import styles from './AcceptanceCriteriaPage.module.css';

type TabKey = 'criteria' | 'documents' | 'methods';

interface Filters {
  search: string;
  testCode?: string;
  status?: string;
  origin?: string;
  includeSuperseded: boolean;
}

const EMPTY_FILTERS: Filters = { search: '', includeSuperseded: false };

export function AcceptanceCriteriaPage() {
  const { t } = useTranslation();
  const lang = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const { actor, activeUser } = useLocalUser();
  const criteria = useCurrentCriteria();
  const superseded = useSupersededCriteria();
  const documents = useReferenceDocuments();
  const methods = useCalibrationMethods();

  const canConfigure = hasPermission(actor, 'criteria:configure');
  const canApprove = hasPermission(actor, 'criteria:approve');

  const tabParam = searchParams.get('tab');
  const activeTab: TabKey =
    tabParam === 'documents' || tabParam === 'methods' ? tabParam : 'criteria';

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'revise';
    criterion: AcceptanceCriterion | null;
  }>({ open: false, mode: 'create', criterion: null });
  const [approvalState, setApprovalState] = useState<{
    open: boolean;
    mode: 'approve' | 'withdraw';
    criterion: AcceptanceCriterion | null;
  }>({ open: false, mode: 'approve', criterion: null });

  const allCriteria = useMemo(
    () =>
      filters.includeSuperseded ? [...(criteria ?? []), ...(superseded ?? [])] : (criteria ?? []),
    [criteria, superseded, filters.includeSuperseded],
  );

  const filtered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return allCriteria.filter((criterion) => {
      if (filters.testCode && criterion.testCode !== filters.testCode) return false;
      if (filters.status && criterion.approvalStatus !== filters.status) return false;
      if (filters.origin && criterion.origin !== filters.origin) return false;
      if (search) {
        const haystack = [
          criterion.code,
          criterion.parameterKey,
          criterion.parameter.en,
          criterion.parameter.ar ?? '',
          criterion.sourceDocumentCode,
          criterion.methodCode,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
  }, [allCriteria, filters]);

  const selected = useMemo(
    () => allCriteria.find((criterion) => criterion.id === selectedId) ?? null,
    [allCriteria, selectedId],
  );

  const counts = useMemo(() => {
    const list = criteria ?? [];
    return {
      total: list.length,
      approved: list.filter((criterion) => criterion.approvalStatus === 'APPROVED').length,
      pending: list.filter((criterion) => criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL')
        .length,
      notConfigured: list.filter((criterion) => criterion.approvalStatus === 'NOT_CONFIGURED')
        .length,
      superseded: (superseded ?? []).length,
    };
  }, [criteria, superseded]);

  return (
    <>
      <PageHeader
        icon={<SafetyCertificateOutlined />}
        title={t('criteria.title')}
        subtitle={t('criteria.subtitle')}
        extra={
          <Tooltip title={canConfigure ? undefined : t('criteria.permission.configure')}>
            <span>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!canConfigure}
                onClick={() => setFormState({ open: true, mode: 'create', criterion: null })}
              >
                {t('criteria.actions.new')}
              </Button>
            </span>
          </Tooltip>
        }
      />

      {!canConfigure && !canApprove ? (
        <Alert
          className={styles.permissionAlert}
          type="info"
          showIcon
          message={t('criteria.permission.readOnly', {
            role: activeUser ? t(`roles.${activeUser.roleId}`) : t('common.unknown'),
          })}
        />
      ) : null}

      <div className={styles.kpis}>
        <StatCard label={t('criteria.kpi.total')} value={counts.total} accent="#2f6f6b" />
        <StatCard label={t('criteria.kpi.approved')} value={counts.approved} accent="#2e7d32" />
        <StatCard label={t('criteria.kpi.pending')} value={counts.pending} accent="#b7791f" />
        <StatCard
          label={t('criteria.kpi.notConfigured')}
          value={counts.notConfigured}
          accent="#8793ab"
        />
        <StatCard label={t('criteria.kpi.superseded')} value={counts.superseded} accent="#8793ab" />
      </div>

      <Card className={styles.card}>
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setSearchParams(key === 'criteria' ? {} : { tab: key })}
          items={[
            {
              key: 'criteria',
              label: t('criteria.tabs.criteria'),
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Row gutter={[12, 12]} align="middle">
                    <Col xs={24} md={9} lg={9}>
                      <Input.Search
                        allowClear
                        placeholder={t('criteria.filters.searchPlaceholder')}
                        aria-label={t('criteria.filters.searchPlaceholder')}
                        value={filters.search}
                        onChange={(event) => setFilters({ ...filters, search: event.target.value })}
                      />
                    </Col>
                    <Col xs={12} md={5} lg={4}>
                      <label className="visually-hidden" htmlFor="criteria-filter-test">
                        {t('common.test')}
                      </label>
                      <Select
                        id="criteria-filter-test"
                        allowClear
                        style={{ width: '100%' }}
                        placeholder={t('common.test')}
                        value={filters.testCode}
                        onChange={(value) => setFilters({ ...filters, testCode: value })}
                        options={TEST_CODES.map((code) => ({
                          value: code,
                          label: `${code} — ${pickText(getTestDefinition(code).name, lang)}`,
                        }))}
                      />
                    </Col>
                    <Col xs={12} md={4} lg={4}>
                      <label className="visually-hidden" htmlFor="criteria-filter-status">
                        {t('common.approval')}
                      </label>
                      <Select
                        id="criteria-filter-status"
                        allowClear
                        style={{ width: '100%' }}
                        placeholder={t('common.approval')}
                        value={filters.status}
                        onChange={(value) => setFilters({ ...filters, status: value })}
                        options={[
                          'APPROVED',
                          'PENDING_TECHNICAL_APPROVAL',
                          'NOT_CONFIGURED',
                          'SUPERSEDED',
                        ].map((value) => ({ value, label: t(`criteria.status.${value}`) }))}
                      />
                    </Col>
                    <Col xs={12} md={4} lg={3}>
                      <label className="visually-hidden" htmlFor="criteria-filter-origin">
                        {t('common.origin')}
                      </label>
                      <Select
                        id="criteria-filter-origin"
                        allowClear
                        style={{ width: '100%' }}
                        placeholder={t('common.origin')}
                        value={filters.origin}
                        onChange={(value) => setFilters({ ...filters, origin: value })}
                        options={[
                          'SOURCE_DOCUMENT',
                          'USER_SPECIFIED',
                          'TECHNICAL_INTERPRETATION',
                          'PENDING_DECISION',
                        ].map((value) => ({ value, label: t(`criteria.origin.${value}`) }))}
                      />
                    </Col>
                    <Col xs={12} md={2} lg={4}>
                      <Space size={8}>
                        <Switch
                          id="criteria-filter-superseded"
                          checked={filters.includeSuperseded}
                          onChange={(checked) =>
                            setFilters({ ...filters, includeSuperseded: checked })
                          }
                        />
                        <label htmlFor="criteria-filter-superseded">
                          {t('criteria.filters.includeSuperseded')}
                        </label>
                      </Space>
                    </Col>
                  </Row>

                  <CriteriaTable
                    criteria={filtered}
                    loading={criteria === undefined}
                    canConfigure={canConfigure}
                    canApprove={canApprove}
                    onSelect={(criterion) => setSelectedId(criterion.id)}
                    onRevise={(criterion) =>
                      setFormState({ open: true, mode: 'revise', criterion })
                    }
                    onApprove={(criterion) =>
                      setApprovalState({ open: true, mode: 'approve', criterion })
                    }
                  />
                </Space>
              ),
            },
            {
              key: 'documents',
              label: t('criteria.tabs.documents'),
              children: (
                <SourceDocumentsTab
                  documents={documents ?? []}
                  loading={documents === undefined}
                  canConfigure={canConfigure}
                />
              ),
            },
            {
              key: 'methods',
              label: t('criteria.tabs.methods'),
              children: (
                <MethodsTab
                  methods={methods ?? []}
                  documents={documents ?? []}
                  loading={methods === undefined}
                  canConfigure={canConfigure}
                  canApprove={canApprove}
                />
              ),
            },
          ]}
        />
      </Card>

      <CriterionDetailsDrawer
        criterion={selected}
        open={selected !== null}
        documents={documents ?? []}
        canConfigure={canConfigure}
        canApprove={canApprove}
        onClose={() => setSelectedId(null)}
        onRevise={(criterion) => {
          setSelectedId(null);
          setFormState({ open: true, mode: 'revise', criterion });
        }}
        onApprove={(criterion) => setApprovalState({ open: true, mode: 'approve', criterion })}
        onWithdraw={(criterion) => setApprovalState({ open: true, mode: 'withdraw', criterion })}
      />

      <CriterionFormModal
        open={formState.open}
        mode={formState.mode}
        criterion={formState.criterion}
        documents={documents ?? []}
        methods={methods ?? []}
        onClose={() => setFormState((state) => ({ ...state, open: false }))}
      />

      <CriterionApprovalModal
        open={approvalState.open}
        mode={approvalState.mode}
        criterion={approvalState.criterion}
        documents={documents ?? []}
        onClose={() => setApprovalState((state) => ({ ...state, open: false }))}
      />
    </>
  );
}
