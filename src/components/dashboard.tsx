import { classLabel } from '../lib/school-class';
import { officeLabel } from '../features/identity';
import { AttendanceHome } from '../features/attendance/overview';
import { AccountLinks } from './account-links';
import { MonthCalendar } from './month-calendar';
import {
  announcementsUnavailable,
  useAnnouncements,
} from '../features/announcements';
import { useRef, useState } from 'react';
import { ClassScope, useClassGroups } from '../features/class-scope';
import { profileName } from '../lib/profile-name';
import { useLanguage } from '../locales/provider';
import { ContentGrid } from './layout';
import { MotionPressable, Reveal, useReducedMotion } from './motion';
import { router } from 'expo-router';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import type { Identity } from '../features/identity';
import type { Theme } from '../theme/tokens';
import { useTheme } from '../theme/provider';
import { Icon } from './icon';
import { Avatar, Body, Brand, Card, SectionTitle } from './ui';

export function ClubHeader({
  identity,
  compact = false,
  context,
}: {
  identity: Identity | null;
  compact?: boolean;
  context?: string;
}) {
  const { t, language } = useLanguage();
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const { width, height } = useWindowDimensions();
  const [position, setPosition] = useState<{
    top: number;
    right: number;
  } | null>(null);
  return (
    <View style={styles.header}>
      {!compact && identity?.clubLogo && identity.logoOwner && (
        <Avatar
          name={identity.clubName}
          owner={identity.logoOwner}
          version={identity.clubLogo}
          size={42}
        />
      )}
      {compact && width >= 640 && (
        <View
          style={{
            backgroundColor: theme.color.primaryDark,
            width: 36,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 8,
            marginRight: 8,
          }}
        >
          <Icon name="code" color={theme.color.background} size={23} />
        </View>
      )}
      <Brand
        compact={
          compact || width < theme.breakpoint.medium || !!identity?.clubLogo
        }
        subtitle={context ?? identity?.clubName ?? 'Your school club'}
      />
      <View ref={anchor} collapsable={false}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={t('Account menu')}
          accessibilityState={{ expanded: !!position }}
          onPress={() =>
            anchor.current?.measureInWindow((x, y, w, h) =>
              setPosition({
                top: Math.min(y + h + 4, height / 2),
                right: Math.max(8, width - x - w),
              }),
            )
          }
          style={styles.profile}
        >
          <View aria-hidden accessible={false}>
            <Avatar
              owner={identity?.profile.id}
              version={identity?.profile.avatar_id}
              name={identity ? profileName(identity.profile, language) : ''}
              fallbackIcon="user"
              size={compact ? 34 : 40}
            />
          </View>
        </MotionPressable>
      </View>
      <Modal
        animationType={reduced ? 'none' : 'fade'}
        visible={!!position}
        transparent
        onRequestClose={() => setPosition(null)}
      >
        <View style={{ flex: 1 }}>
          <Pressable
            accessible={false}
            onPress={() => setPosition(null)}
            style={StyleSheet.absoluteFill}
          />
          {position && (
            <Reveal
              variant="overlay"
              style={{
                position: 'absolute',
                ...position,
                width: Math.min(width - 24, 310),
              }}
            >
              <ScrollView
                accessibilityViewIsModal
                style={{
                  maxHeight: height - position.top - 16,
                  backgroundColor: theme.color.surface,
                  borderColor: theme.color.border,
                  borderWidth: 1,
                  borderRadius: 16,
                }}
                contentContainerStyle={{ padding: 12, gap: 5 }}
              >
                <AccountLinks
                  identity={identity}
                  compact={compact}
                  close={() => setPosition(null)}
                />
              </ScrollView>
            </Reveal>
          )}
        </View>
      </Modal>
    </View>
  );
}
export function IdentityStats({ identity }: { identity: Identity }) {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const role =
    identity.role === 'super_admin'
      ? officeLabel(identity.office)
      : identity.role === 'admin'
        ? 'Admin'
        : 'Member';
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 16,
        flexWrap: 'wrap',
        borderBottomWidth: 1,
        borderColor: theme.color.border,
        paddingBottom: 16,
      }}
    >
      <Body>
        {t('Membership')} ·{' '}
        {t(
          identity.member
            ? 'Active'
            : identity.application === 'pending'
              ? 'In review'
              : 'Not joined',
        )}
      </Body>
      <Body>
        {t('Your class')} ·{' '}
        <Text>
          {classLabel(identity.profile.class_name, language) || t('Not set')}
        </Text>
      </Body>
      <Body>
        {t('Your role')} · {t(role)}
      </Body>
    </View>
  );
}
function OverviewLink({
  label,
  title,
  icon,
  onPress,
  children,
}: React.PropsWithChildren<{
  label: string;
  title: string;
  icon: import('./icon').IconName;
  onPress: () => void;
}>) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.7 }}
    >
      <Card
        style={[
          styles.overviewCard,
          {
            borderTopWidth: 3,
            borderTopColor:
              icon === 'calendar'
                ? theme.color.blue
                : icon === 'announcement'
                  ? theme.color.amber
                  : theme.color.primary,
          },
        ]}
        delay={100}
      >
        <View style={styles.cardHeading}>
          <View style={styles.copy}>
            <SectionTitle icon={icon}>{title}</SectionTitle>
          </View>
          <Icon name="chevron" size={18} color={theme.color.muted} />
        </View>
        {children}
      </Card>
    </MotionPressable>
  );
}
export function ClubOverview({ teach = false }: { teach?: boolean }) {
  const [scope, setScope] = useState('all');
  const groups = useClassGroups(teach);
  const { t } = useLanguage();
  const announcements = useAnnouncements(0, true, scope);
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <>
      <ClassScope value={scope} change={setScope} groups={groups.data} />
      <ContentGrid>
        <OverviewLink
          label={t('Attendance')}
          title={t('Attendance check-in')}
          icon="attendance"
          onPress={() => router.push('/(tabs)/attendance')}
        >
          <AttendanceHome />
        </OverviewLink>
        <OverviewLink
          label={t('Club announcements')}
          title={t('Announcements')}
          icon="announcement"
          onPress={() => router.push('/announcements')}
        >
          {announcements.data?.items.length ? (
            announcements.data.items.map((item) => (
              <View key={item.id} style={styles.highlight}>
                <View style={styles.copy}>
                  <Text style={styles.cardSubtitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.detail}>
                    {item.group_name ?? t('Big class')}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Body>
              {t(
                announcements.error
                  ? announcements.error === announcementsUnavailable
                    ? announcementsUnavailable
                    : 'Announcements could not load.'
                  : announcements.data
                    ? 'No announcements yet.'
                    : 'Loading announcements…',
              )}
            </Body>
          )}
        </OverviewLink>
      </ContentGrid>
      <MonthCalendar scope={scope} />
    </>
  );
}
const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    profile: {
      minWidth: 44,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
    copy: { flex: 1, gap: 10 },
    overviewCard: { padding: 14, gap: 8 },
    cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardSubtitle: {
      fontFamily: theme.font,
      fontSize: 14,
      lineHeight: 21,
      fontWeight: '700',
      color: theme.color.text,
    },
    detail: {
      fontFamily: theme.font,
      fontSize: 12,
      lineHeight: 19,
      color: theme.color.muted,
    },
    eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    eventIcon: {
      padding: 10,
      backgroundColor: theme.color.subtle,
      borderRadius: 12,
    },
    highlight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      backgroundColor: theme.color.subtle,
      borderRadius: theme.radii.control,
      paddingHorizontal: 10,
    },
  });
