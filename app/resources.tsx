import { ListBackButton } from '../src/components/list-back-button';
import { useRouteParams, useUpdateListParams } from '../src/navigation/history';
import { router, useLocalSearchParams } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSession } from '../src/features/session';
import { cacheResource } from '../src/features/resource-cache';
import {
  OfflineReading,
  useResourcesOffline,
} from '../src/features/resources-offline';
import {
  Badge,
  Body,
  Button,
  Card,
  CreationActions,
  Toolbar,
  RowList,
  ListItem,
  Field,
  NavigationRow,
  Notice,
  Screen,
  SectionTitle,
} from '../src/components/ui';
import { ConfirmDialog } from '../src/components/confirm-dialog';
import { Access } from '../src/features/access';
import { useBusy } from '../src/features/busy';
import { Choices, FetchState, Paging } from '../src/components/form-controls';
import {
  openResource,
  readResourceFile,
  loadResourceLibrary,
  resourceId,
  safeResourceUrl,
  setResourceFavorite,
  useResources,
  withdrawResource,
  type Resource,
} from '../src/features/resources';
import { errorMessage } from '../src/lib/validation';
import { useLanguage } from '../src/locales/provider';

const FavoriteMotion = createContext<{
  pulse: { id: string; serial: number } | null;
  celebrate: (id: string) => void;
}>({ pulse: null, celebrate: () => {} });

function FavoriteButton({
  item,
  disabled,
}: {
  item: Resource;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  const { busy, start, finish } = useBusy();
  const [failed, setFailed] = useState(false);
  const { pulse, celebrate } = useContext(FavoriteMotion);
  const label = t(
    item.is_favorite ? 'Remove from favorites' : 'Add to favorites',
  );
  async function change() {
    if (!start()) return;
    setFailed(false);
    try {
      await setResourceFavorite(item.id, !item.is_favorite);
      if (!item.is_favorite) celebrate(item.id);
    } catch {
      setFailed(true);
    } finally {
      finish();
    }
  }
  return (
    <>
      <Button
        title={label}
        accessibilityLabel={label + ' · ' + item.title}
        icon={item.is_favorite ? 'check' : 'bookmark'}
        successPulse={
          item.is_favorite && pulse?.id === item.id ? pulse.serial : 0
        }
        variant="ghost"
        busy={busy}
        disabled={disabled}
        onPress={() => void change()}
      />
      {failed && (
        <Notice error text={t('Could not update favorites. Try again.')} />
      )}
    </>
  );
}

function ResourceList() {
  const { t } = useLanguage();
  const params = useRouteParams('resources');
  const search = params.q ?? '';
  const [draft, setDraft] = useState<string>();
  const input = draft ?? search;
  const favoritesOnly = params.view === 'favorites';
  const update = useUpdateListParams('resources');
  const page = Number(params.page ?? 0);
  const setPage = (value: number) => update({ page: String(value) });
  const library = useResources(search, page, undefined, favoritesOnly);
  const itemCount = library.data?.items.length;
  const recoveringPage = useRef(false);
  useEffect(() => {
    if (library.updating || library.error || itemCount === undefined) return;
    if (favoritesOnly && page > 0 && itemCount === 0) {
      update({ page: recoveringPage.current ? '0' : String(page - 1) });
      recoveringPage.current = true;
    } else {
      recoveringPage.current = false;
    }
  }, [favoritesOnly, page, itemCount, library.updating, library.error, update]);
  function submit(value: string) {
    setDraft(undefined);
    update({ q: value.trim() || undefined, page: '0' });
  }
  function changeView(value: string) {
    update({
      view: value === 'favorites' ? 'favorites' : undefined,
      page: '0',
    });
  }
  return (
    <>
      <Card>
        {library.data &&
          (library.data.can_publish_club || !!library.data.groups.length) && (
            <CreationActions>
              <Button
                title={t('New resource')}
                icon="book"
                onPress={() => router.push('/resource-editor')}
              />

              {process.env.EXPO_PUBLIC_RESOURCE_SCOPE_V2 !== '1' &&
                library.data.groups.map((group) => (
                  <NavigationRow
                    key={group.id}
                    title={t('New resource for {group}').replace(
                      '{group}',
                      group.name,
                    )}
                    icon="book"
                    href={{
                      pathname: '/resource-editor',
                      params: { scope: group.id },
                    }}
                  />
                ))}
            </CreationActions>
          )}
        <Choices
          label={t('Resources')}
          items={[
            ['all', t('All resources')],
            ['favorites', t('My favorites')],
          ]}
          value={favoritesOnly ? 'favorites' : 'all'}
          onChange={changeView}
        />
        <Field
          label={t('Search learning resources')}
          value={input}
          maxLength={120}
          onChangeText={setDraft}
          onSubmitEditing={() => submit(input)}
          returnKeyType="search"
        />
        <Toolbar label={t('Search learning resources')}>
          <Button
            title={t('Search')}
            variant="secondary"
            onPress={() => submit(input)}
          />
          {!!(input || search) && (
            <Button
              title={t('Clear search')}
              variant="ghost"
              onPress={() => submit('')}
            />
          )}
        </Toolbar>
      </Card>
      {!library.data ? (
        <FetchState
          error={library.error && t(library.error)}
          retry={library.refresh}
        />
      ) : (
        <>
          {library.error && (
            <FetchState error={library.error} retry={library.refresh} />
          )}
          {library.updating && <Body>{t('Updating…')}</Body>}
          {!library.data.items.length && (
            <Card>
              <Body>
                {t(
                  favoritesOnly
                    ? search
                      ? 'No favorites match your search.'
                      : 'No favorites yet.'
                    : search
                      ? 'No resources match your search.'
                      : 'No resources on this page.',
                )}
              </Body>
              {favoritesOnly && !search && (
                <Button
                  title={t('Browse all resources')}
                  variant="secondary"
                  onPress={() => changeView('all')}
                />
              )}
            </Card>
          )}
          {library.data.items.length > 0 && (
            <RowList>
              {library.data.items.slice(0, 20).map((item) => (
                <ListItem key={item.id}>
                  <Badge label={item.group_name ?? t('Big class')} />
                  <NavigationRow
                    title={item.title}
                    icon="book"
                    onPress={() =>
                      router.push({
                        pathname: '/resources',
                        params: { id: item.id },
                      })
                    }
                  />
                  {!!item.description && <Body>{item.description}</Body>}
                  <FavoriteButton item={item} disabled={library.updating} />
                </ListItem>
              ))}
            </RowList>
          )}
          <Paging
            page={page}
            count={library.data.items.length}
            onChange={setPage}
          />
          <Button
            title={t('Refresh')}
            variant="ghost"
            onPress={library.refresh}
          />
        </>
      )}
    </>
  );
}

function ResourceDetail({
  item,
  account,
}: {
  item: Resource;
  account: string;
}) {
  const { t, dueLabel } = useLanguage();
  const { busy, start, finish } = useBusy();
  const [confirm, setConfirm] = useState(false);
  const url = item.url && safeResourceUrl(item.url);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function run(action: () => Promise<void>) {
    if (!start()) return;
    setError('');
    try {
      await action();
    } catch (failure) {
      setConfirm(false);
      setError(errorMessage(failure));
    } finally {
      finish();
    }
  }
  return (
    <Card immediate>
      <SectionTitle icon="book">{item.title}</SectionTitle>
      <Badge label={item.group_name ?? t('Big class')} />
      <Body>
        {t('Updated')} · {dueLabel(item.updated_at)}
      </Body>
      {!!item.description && <Body>{item.description}</Body>}
      {item.filename && <Body>{item.filename}</Body>}
      {url && <Body>{new URL(url).host}</Body>}
      <Button
        title={t(item.filename ? 'Download file' : 'Open link')}
        busy={busy}
        onPress={() => void run(() => openResource(item))}
      />
      <FavoriteButton item={item} />
      {Platform.OS === 'web' && item.group_id === null && (
        <Button
          title={t(saved ? 'Saved in this tab' : 'Save for offline reading')}
          variant="secondary"
          disabled={busy || saved}
          onPress={() =>
            void run(async () => {
              const ok = await cacheResource(account, async () => {
                const latest = (await loadResourceLibrary('', 0, item.id))
                  .items[0];
                if (!latest || latest.group_id !== null)
                  throw Error('Resource unavailable.');
                return {
                  id: latest.id,
                  revision: latest.revision,
                  title: latest.title,
                  description: latest.description,
                  ...(latest.filename
                    ? { file: await readResourceFile(latest) }
                    : {}),
                };
              });
              setSaved(ok);
            })
          }
        />
      )}
      {!!error && <Notice error text={t(error)} />}
      {item.can_manage && (
        <>
          <Button
            title={t('Edit resource')}
            variant="secondary"
            disabled={busy}
            onPress={() =>
              router.push({
                pathname: '/resource-editor',
                params: { id: item.id },
              })
            }
          />
          <Button
            title={t('Withdraw resource')}
            variant="ghost"
            disabled={busy}
            onPress={() => setConfirm(true)}
          />
          <ConfirmDialog
            visible={confirm}
            title={t('Withdraw this resource?')}
            message={t('Members will lose access to this resource.')}
            confirmTitle={t('Withdraw resource')}
            busy={busy}
            onCancel={() => setConfirm(false)}
            onConfirm={() =>
              void run(async () => {
                await withdrawResource(item);
                router.dismissTo('/resources');
              })
            }
          />
        </>
      )}
    </Card>
  );
}

function Detail({ id, account }: { id: string; account: string }) {
  const { t } = useLanguage();
  const library = useResources('', 0, id);
  if (!library.data)
    return (
      <FetchState
        error={library.error && t(library.error)}
        retry={library.refresh}
      />
    );
  const item = library.data.items[0];
  return (
    <>
      {library.error && (
        <FetchState error={library.error} retry={library.refresh} />
      )}
      {item ? (
        <ResourceDetail key={item.revision} item={item} account={account} />
      ) : (
        <Notice error text={t('Resource unavailable.')} />
      )}
    </>
  );
}

export default function Resources() {
  const { t } = useLanguage();
  const { id } = useLocalSearchParams();
  const validId = resourceId(id);
  const offline = useResourcesOffline();
  const { session, recovery } = useSession();
  const serial = useRef(0);
  const [pulse, setPulse] = useState<{ id: string; serial: number } | null>(
    null,
  );
  useEffect(() => {
    if (!pulse) return;
    const timeout = setTimeout(() => setPulse(null), 1600);
    return () => clearTimeout(timeout);
  }, [pulse]);
  if (offline && session && !recovery)
    return (
      <Screen title={t('Learning resources')}>
        <OfflineReading account={session.user.id} />
      </Screen>
    );
  return (
    <Screen
      layout={validId ? 'detail' : 'list'}
      immediate
      title={t(id ? 'Resource details' : 'Learning resources')}
    >
      {id !== undefined && <ListBackButton route="resources" detail />}
      <FavoriteMotion.Provider
        value={{
          pulse,
          celebrate: (id) => setPulse({ id, serial: ++serial.current }),
        }}
      >
        <Access route="resources">
          {({ profile }) =>
            validId ? (
              <Detail
                key={profile.id + validId}
                id={validId}
                account={profile.id}
              />
            ) : id === undefined ? (
              <ResourceList key={profile.id} />
            ) : (
              <Notice error text={t('Resource unavailable.')} />
            )
          }
        </Access>
      </FavoriteMotion.Provider>
    </Screen>
  );
}
