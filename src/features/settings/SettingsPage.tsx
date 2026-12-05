import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import { EditOutlined, PlusOutlined, SettingOutlined } from '@ant-design/icons';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useAppPreferences } from '@/app/providers/AppPreferencesProvider';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusTag } from '@/components/status/StatusTag';
import {
  APP_VERSION,
  DB_NAME,
  DB_SCHEMA_VERSION,
  SEED_VERSION,
  type Language,
  type ThemeMode,
} from '@/core/config/app';
import { ORGANIZATION } from '@/core/config/organization';
import { db } from '@/core/db/database';
import { TABLE_NAMES } from '@/core/db/schema';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatBytes, formatDateTime } from '@/core/utils/format';
import { identityRepository } from '@/domain/identity/identityRepository';
import { identityService } from '@/domain/identity/identityService';
import type { Role, RoleCode, User, UserInput } from '@/domain/identity/types';
import { listMigrations } from '@/domain/migrations/migrationsService';
import { APPROVAL_PERMISSIONS } from '@/domain/shared/permissions';
import { OfflineCacheTab } from './OfflineCacheTab';
import { hasPermission } from '@/domain/shared/requirePermission';
import { pickText } from '@/domain/shared/localized';
import { toErrorMessage } from '@/domain/shared/errors';
import styles from './SettingsPage.module.css';

const { Text, Paragraph } = Typography;

function permissionLabelKey(code: string): string {
  return `permissions.${code.replace(':', '_')}`;
}

function GeneralTab() {
  const { t } = useTranslation();
  const { language, setLanguage, themeMode, setThemeMode } = useAppPreferences();
  const { activeUser } = useLocalUser();
  const lang = useLanguage();

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('common.language')}>
          <Segmented
            value={language}
            onChange={(value) => setLanguage(value as Language)}
            options={[
              { label: 'English', value: 'en' },
              { label: 'العربية', value: 'ar' },
            ]}
          />
        </Descriptions.Item>
        <Descriptions.Item label={t('common.theme')}>
          <Segmented
            value={themeMode}
            onChange={(value) => setThemeMode(value as ThemeMode)}
            options={[
              { label: t('common.light'), value: 'light' },
              { label: t('common.dark'), value: 'dark' },
              { label: t('common.systemTheme'), value: 'system' },
            ]}
          />
        </Descriptions.Item>
        <Descriptions.Item label={t('app.activeProfile')}>
          {activeUser
            ? `${pickText(activeUser.name, lang)} — ${t(`roles.${activeUser.roleId}`)}`
            : '—'}
        </Descriptions.Item>
      </Descriptions>
      <Alert type="info" showIcon message={t('settings.general.note')} />
    </Space>
  );
}

function OrganizationTab() {
  const { t } = useTranslation();
  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('settings.organization.note')} />
      <div className={styles.letterheadPreview}>
        <OfficialHeader variant="full" />
      </div>
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('settings.organization.application')}>
          {ORGANIZATION.appName}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.organization.module')}>
          {ORGANIZATION.primaryModule}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.organization.location')}>
          {ORGANIZATION.location.en} · {ORGANIZATION.location.ar}
        </Descriptions.Item>
      </Descriptions>
    </Space>
  );
}

function UsersTab() {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const users = useLiveQuery(() => identityRepository.listUsers(), [], undefined);
  const roles = useLiveQuery(() => identityRepository.listRoles(), [], undefined);
  const canManage = hasPermission(actor, 'users:manage');

  const [editing, setEditing] = useState<User | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<UserInput>();

  useEffect(() => {
    if (editing) {
      form.setFieldsValue({
        nameEn: editing.name.en,
        nameAr: editing.name.ar ?? '',
        titleEn: editing.title?.en ?? '',
        titleAr: editing.title?.ar ?? '',
        roleId: editing.roleId,
        active: editing.active,
      });
    } else if (createOpen) {
      form.resetFields();
      form.setFieldsValue({ roleId: 'ENGINEER', active: true });
    }
  }, [editing, createOpen, form]);

  const handleSubmit = async () => {
    let values: UserInput;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor) return;
    try {
      if (editing) {
        await identityService.updateUser(editing.id, values, actor);
        void message.success(t('settings.users.updated'));
      } else {
        await identityService.createUser(values, actor);
        void message.success(t('settings.users.created'));
      }
      setEditing(null);
      setCreateOpen(false);
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const columns: TableColumnsType<User> = [
    {
      title: t('common.name'),
      key: 'name',
      render: (_, user) => (
        <Space direction="vertical" size={0}>
          <Text strong>{pickText(user.name, lang)}</Text>
          {user.title ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {pickText(user.title, lang)}
            </Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: t('common.role'),
      dataIndex: 'roleId',
      key: 'roleId',
      width: 240,
      render: (roleId: RoleCode) => <Tag>{t(`roles.${roleId}`)}</Tag>,
    },
    {
      title: t('common.status'),
      dataIndex: 'active',
      key: 'active',
      width: 120,
      render: (active: boolean) =>
        active ? (
          <StatusTag tone="success" label={t('common.active')} />
        ) : (
          <StatusTag tone="neutral" label={t('common.inactive')} />
        ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 100,
      render: (_, user) => (
        <Tooltip title={canManage ? t('common.edit') : t('settings.users.permission')}>
          <span>
            <Button
              type="text"
              icon={<EditOutlined />}
              disabled={!canManage}
              onClick={() => setEditing(user)}
              aria-label={t('common.edit')}
            />
          </span>
        </Tooltip>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Alert type="warning" showIcon message={t('settings.users.note')} />

      <div className={styles.toolbar}>
        <Text type="secondary">
          {t('settings.users.count', { total: users?.length ?? 0, count: users?.length ?? 0 })}
        </Text>
        <Tooltip title={canManage ? undefined : t('settings.users.permission')}>
          <span>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canManage}
              onClick={() => setCreateOpen(true)}
            >
              {t('settings.users.add')}
            </Button>
          </span>
        </Tooltip>
      </div>

      <Table<User>
        rowKey="id"
        columns={columns}
        dataSource={users ?? []}
        loading={users === undefined}
        pagination={false}
      />

      <Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 8 }}>
        {t('settings.users.approvalLegend')}
      </Paragraph>

      <div className={styles.roles}>
        {(roles ?? []).map((role: Role) => (
          <Card
            key={role.id}
            size="small"
            title={t(`roles.${role.code}`)}
            className={styles.roleCard}
          >
            <Paragraph type="secondary" style={{ marginBottom: 10 }}>
              {t(`roleDescriptions.${role.code}`)}
            </Paragraph>
            <Space size={[6, 6]} wrap>
              {role.permissions.map((permission) => (
                <StatusTag
                  key={permission}
                  tone={APPROVAL_PERMISSIONS.includes(permission) ? 'warning' : 'neutral'}
                  label={t(permissionLabelKey(permission))}
                />
              ))}
            </Space>
          </Card>
        ))}
      </div>

      <Modal
        open={createOpen || editing !== null}
        onCancel={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
        onOk={() => void handleSubmit()}
        okText={editing ? t('common.save') : t('common.create')}
        cancelText={t('common.cancel')}
        title={editing ? t('settings.users.editTitle') : t('settings.users.addTitle')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="nameEn"
            label={`${t('common.name')} (EN)`}
            rules={[{ required: true, min: 2 }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="nameAr" label={`${t('common.name')} (AR)`}>
            <Input dir="rtl" />
          </Form.Item>
          <Form.Item name="titleEn" label={`${t('common.title')} (EN)`}>
            <Input />
          </Form.Item>
          <Form.Item name="titleAr" label={`${t('common.title')} (AR)`}>
            <Input dir="rtl" />
          </Form.Item>
          <Form.Item name="roleId" label={t('common.role')} rules={[{ required: true }]}>
            <Select
              options={(['ENGINEER', 'MANAGER', 'ADMIN'] as const).map((code) => ({
                value: code,
                label: t(`roles.${code}`),
              }))}
            />
          </Form.Item>
          <Form.Item name="active" label={t('common.active')} valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}

function StorageTab() {
  const { t } = useTranslation();
  const lang = useLanguage();
  const migrations = useLiveQuery(() => listMigrations(), [], undefined);
  const counts = useLiveQuery(
    async () => {
      const entries = await Promise.all(
        TABLE_NAMES.map(async (table) => [table, await db.table(table).count()] as const),
      );
      return Object.fromEntries(entries) as Record<string, number>;
    },
    [],
    undefined,
  );
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (navigator.storage?.estimate) {
      void navigator.storage.estimate().then((estimate) => {
        if (!cancelled) {
          setQuota({ usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const tableData = useMemo(
    () => TABLE_NAMES.map((table) => ({ key: table, table, count: counts?.[table] ?? 0 })),
    [counts],
  );

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Alert type="warning" showIcon message={t('settings.storage.warning')} />

      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('settings.storage.dbName')}>
          <Text code>{DB_NAME}</Text>
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.storage.schemaVersion')}>
          {DB_SCHEMA_VERSION}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.storage.engine')}>
          IndexedDB (Dexie.js)
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.storage.quota')}>
          {quota
            ? `${formatBytes(quota.usage, lang)} / ${formatBytes(quota.quota, lang)}`
            : t('common.notAvailable')}
        </Descriptions.Item>
      </Descriptions>

      <Table
        size="small"
        pagination={false}
        dataSource={tableData}
        columns={[
          { title: t('settings.storage.table'), dataIndex: 'table', key: 'table' },
          {
            title: t('settings.storage.records'),
            dataIndex: 'count',
            key: 'count',
            width: 140,
            render: (value: number) => <span className="tabular-nums">{value}</span>,
          },
        ]}
      />

      <Descriptions column={1} bordered size="small" title={t('settings.storage.migrations')}>
        {(migrations ?? []).map((migration) => (
          <Descriptions.Item
            key={migration.version}
            label={`v${migration.version} — ${migration.name}`}
          >
            {formatDateTime(migration.appliedAt)} ·{' '}
            {t('settings.storage.appVersion', { version: migration.appVersion })}
          </Descriptions.Item>
        ))}
      </Descriptions>
    </Space>
  );
}

function AboutTab() {
  const { t } = useTranslation();
  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('settings.about.application')}>
          {ORGANIZATION.appName}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.about.version')}>{APP_VERSION}</Descriptions.Item>
        <Descriptions.Item label={t('settings.about.dbSchema')}>
          {DB_SCHEMA_VERSION}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.about.seedVersion')}>
          {SEED_VERSION}
        </Descriptions.Item>
      </Descriptions>

      <Alert
        type="warning"
        showIcon
        message={t('settings.about.disclaimerTitle')}
        description={t('settings.about.disclaimer')}
      />
      <Alert
        type="info"
        showIcon
        message={t('settings.about.deliveryTitle')}
        description={t('settings.about.delivery')}
      />
    </Space>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        icon={<SettingOutlined />}
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
      />
      <Card style={{ borderRadius: 14 }}>
        <Tabs
          defaultActiveKey="general"
          items={[
            { key: 'general', label: t('settings.tabs.general'), children: <GeneralTab /> },
            {
              key: 'organization',
              label: t('settings.tabs.organization'),
              children: <OrganizationTab />,
            },
            { key: 'users', label: t('settings.tabs.users'), children: <UsersTab /> },
            { key: 'storage', label: t('settings.tabs.storage'), children: <StorageTab /> },
            {
              key: 'offline',
              label: t('settings.tabs.offline'),
              children: <OfflineCacheTab />,
            },
            { key: 'about', label: t('settings.tabs.about'), children: <AboutTab /> },
          ]}
        />
      </Card>
    </>
  );
}
