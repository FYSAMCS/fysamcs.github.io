import { classLabel } from '../src/lib/school-class';
import { View } from 'react-native';
import {
  StudentChoice,
  StudentSelectionBar,
  useStudentSelection,
} from '../src/components/student-selection';
import { useContentWidth } from '../src/components/layouts/layout-context';
import {
  returnToSource,
  useRouteParams,
  useUpdateListParams,
} from '../src/navigation/history';
import {
  hasBilingualNames,
  profileName,
  type ProfileNames,
} from '../src/lib/profile-name';
import { useLanguage } from '../src/locales/provider';
import { ConfirmDialog } from '../src/components/confirm-dialog';
import { useBusy } from '../src/features/busy';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Body,
  Button,
  Card,
  Heading,
  Loading,
  Notice,
  Screen,
  Badge,
  SectionTitle,
} from '../src/components/ui';
import { Paging, pageSize } from '../src/components/form-controls';
import { Access } from '../src/features/access';
import { client } from '../src/lib/supabase';
import { errorMessage } from '../src/lib/validation';
type Application = {
  id: string;
  created_at: string;
  profiles: ProfileNames & { student_id: string | null; class_name: string };
};
const classic = (process.env.EXPO_PUBLIC_ADMIN_V2_SECTIONS ?? '')
  .split(',')
  .includes('applications');
function Applications({ bilingual }: { bilingual: boolean }) {
  const { t, language, dayLabel } = useLanguage();
  const width = useContentWidth();
  const [decision, setDecision] = useState<{
    ids: string[];
    approve: boolean;
  } | null>(null);
  const selection = useStudentSelection((row: Application) => row.id);
  const [legacyPage, setLegacyPage] = useState(0);
  const [details, setDetails] = useState<string | null>(null);
  const params = useRouteParams('administration');
  const update = useUpdateListParams('administration');
  const page = classic ? legacyPage : Number(params.page ?? 0);
  const setPage = useCallback(
    (next: number) => {
      if (classic) setLegacyPage(next);
      else update({ page: String(next) });
    },
    [update],
  );
  const generation = useRef(0);
  const [rows, setRows] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const { busy, start, finish } = useBusy();
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const requestId = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const { data, error } = await client()
        .from('membership_applications')
        .select(
          `id,created_at,profiles!membership_applications_user_id_fkey(display_name,student_id,class_name${bilingual ? ',name_zh,name_en' : ''})`,
        )
        .eq('status', 'pending')
        .order('created_at')
        .order('id')
        .range(page * pageSize, (page + 1) * pageSize)
        .returns<Application[]>();
      if (error) throw error;
      if (requestId === generation.current) {
        if (!data?.length && page > 0) setPage(page - 1);
        setRows(data ?? []);
      }
    } catch (error) {
      if (requestId !== generation.current) return;
      setError(errorMessage(error));
      setRows([]);
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
  }, [bilingual, page, setPage]);
  // Remote query loading state is synchronized with its network request.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const counter = generation;
    return () => {
      counter.current++;
    };
  }, [load]);
  const review = async (ids: string[], approve: boolean) => {
    if (!start()) return;
    setError('');
    try {
      const { error } = await (ids.length === 1
        ? client().rpc('review_membership', {
            p_application_id: ids[0],
            p_approve: approve,
          })
        : client().rpc('review_memberships', {
            p_ids: ids,
            p_approve: approve,
          }));
      if (error) throw error;
      selection.close();
      await load();
    } catch (error) {
      if (errorMessage(error) === 'Application already reviewed') {
        await load();
      }
      setError(errorMessage(error));
    } finally {
      finish();
    }
  };
  return (
    <>
      <ConfirmDialog
        visible={decision !== null}
        title={t(
          decision?.approve ? 'Approve membership' : 'Decline application?',
        )}
        message={
          decision
            ? [
                [...rows, ...selection.selected]
                  .filter(
                    (row, index, list) =>
                      decision.ids.includes(row.id) &&
                      list.findIndex((entry) => entry.id === row.id) === index,
                  )
                  .map((row) => profileName(row.profiles, language))
                  .join(' · '),
                t(
                  decision.approve
                    ? 'Approval gives the selected students access to member content.'
                    : 'The student can apply again after the waiting period.',
                ),
              ].join('\n')
            : undefined
        }
        busy={busy}
        onCancel={() => setDecision(null)}
        onConfirm={() => {
          if (decision)
            void review(decision.ids, decision.approve).then(() =>
              setDecision(null),
            );
        }}
      />
      {loading ? (
        <Loading />
      ) : (
        <>
          {Boolean(error) && <Notice error text={error} />}
          {rows.length === 0 && !error && (
            <Card>
              <SectionTitle icon="check">{t('All caught up')}</SectionTitle>
              <Body>{t('No applications are waiting for review.')}</Body>
            </Card>
          )}
          <StudentSelectionBar
            selection={selection}
            visible={rows.slice(0, pageSize)}
            busy={busy}
          />
          {selection.enabled && selection.selected.length > 0 && (
            <>
              <Button
                title={t('Approve selected')}
                busy={busy}
                onPress={() =>
                  setDecision({
                    ids: selection.selected.map((row) => row.id),
                    approve: true,
                  })
                }
              />
              <Button
                title={t('Decline selected')}
                variant="secondary"
                busy={busy}
                onPress={() =>
                  setDecision({
                    ids: selection.selected.map((row) => row.id),
                    approve: false,
                  })
                }
              />
            </>
          )}
          {rows.slice(0, pageSize).map((row) => (
            <Card key={row.id}>
              <View
                style={
                  width >= 840
                    ? {
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 24,
                      }
                    : undefined
                }
              >
                <View
                  style={{
                    flexShrink: 1,
                    minWidth: 0,
                    gap: 4,
                    alignItems: 'flex-start',
                  }}
                >
                  <Badge label={t('Awaiting review')} />
                  <Heading>{profileName(row.profiles, language)}</Heading>
                  <Body>
                    {t('Applied')} {dayLabel(row.created_at)}
                  </Body>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flexWrap: width >= 840 ? 'nowrap' : 'wrap',
                    gap: 8,
                  }}
                >
                  {!classic && (
                    <Button
                      title={t(
                        details === row.id
                          ? 'Hide application details'
                          : 'View application details',
                      )}
                      variant="ghost"
                      onPress={() =>
                        setDetails(details === row.id ? null : row.id)
                      }
                    />
                  )}
                  {selection.enabled ? (
                    <StudentChoice
                      name={profileName(row.profiles, language)}
                      checked={selection.has(row)}
                      disabled={busy}
                      onPress={() => selection.toggle(row)}
                    />
                  ) : (
                    <>
                      <Button
                        icon="check"
                        title={t('Approve membership')}
                        busy={busy}
                        onPress={() =>
                          setDecision({ ids: [row.id], approve: true })
                        }
                      />
                      <Button
                        title={t('Decline application')}
                        variant="secondary"
                        busy={busy}
                        onPress={() =>
                          setDecision({ ids: [row.id], approve: false })
                        }
                      />
                    </>
                  )}
                </View>
              </View>
              {(classic || details === row.id) && (
                <Body>
                  {[
                    row.profiles.student_id,
                    classLabel(row.profiles.class_name, language),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Body>
              )}
            </Card>
          ))}
          <Button
            title={t('Refresh applications')}
            variant="secondary"
            busy={busy}
            onPress={() => void load()}
          />
          <Paging page={page} count={rows.length} onChange={setPage} />
        </>
      )}
    </>
  );
}
export default function Administration() {
  const { t } = useLanguage();
  return (
    <Screen
      layout="administration"
      size="data"
      title={t('Administration')}
      subtitle={t('Membership applications')}
    >
      <Access route="administration">
        {(identity) => (
          <>
            {identity.role === 'super_admin' && (
              <Button
                title={t('Club administration')}
                onPress={() => router.push('/club-admin')}
              />
            )}
            <Applications bilingual={hasBilingualNames(identity.profile)} />
          </>
        )}
      </Access>
      <Button
        title={t('Back')}
        variant="secondary"
        onPress={() => returnToSource('administration')}
      />
    </Screen>
  );
}
