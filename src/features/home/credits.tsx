import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { useGlitchOffset, useReducedMotion } from '../../components/motion';
import { Button } from '../../components/ui';
import { useLanguage } from '../../locales/provider';
import { darkTheme } from '../../theme/tokens';

const creator = '张之腾 Cheong Zhi Teng';
const departments = [
  [
    'Production',
    [
      'Founder',
      'Created by',
      'Executive producer',
      'Directed by',
      'Written by',
    ],
  ],
  [
    'Design',
    [
      'Creative direction',
      'Interface design',
      'Typography',
      'Motion design',
      'Accessibility',
    ],
  ],
  [
    'Engineering',
    [
      'Lead developer',
      'Frontend engineering',
      'Backend engineering',
      'Database design',
      'Localization',
      'Release engineering',
    ],
  ],
  [
    'Quality',
    [
      'Quality assurance',
      'Bug hunting',
      'Continuity',
      'Test direction',
      'Final review',
    ],
  ],
  [
    'Post-production',
    [
      'Edited by',
      'Title design',
      'Credits editor',
      'End credits',
      'Special thanks',
    ],
  ],
] as const;

export function HomeCredits() {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const viewport = Math.max(100, Math.min(360, height * 0.5));
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [playthrough, setPlaythrough] = useState(0);
  const founderOffset = useGlitchOffset(open, playthrough);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef(0);
  const offset = useRef(0);

  useEffect(() => {
    if (!open || !playing || reduced) return;
    let frame: number;
    let lastTime: number | undefined;
    function advance(time: number) {
      const limit = Math.max(0, content.current - viewport);
      if (lastTime !== undefined && limit > 0) {
        offset.current = Math.min(
          limit,
          offset.current + Math.min(50, time - lastTime) * 0.055,
        );
        scroll.current?.scrollTo({ y: offset.current, animated: false });
        if (offset.current >= limit) {
          setFinished(true);
          setPlaying(false);
          return;
        }
      }
      lastTime = time;
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [open, playing, reduced, viewport]);

  function restart() {
    setPlaythrough((value) => value + 1);
    offset.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
    setFinished(false);
    setPlaying(!reduced);
  }
  function close() {
    setPlaying(false);
    setOpen(false);
  }
  return (
    <>
      <Button
        title={t('Credits')}
        variant="ghost"
        onPress={() => {
          restart();
          setOpen(true);
        }}
      />
      <ConfirmDialog
        visible={open}
        title={t('MicroHub credits')}
        danger={false}
        cancelTitle={t('Close credits')}
        confirmTitle={t('Replay credits')}
        onCancel={close}
        onConfirm={restart}
      >
        {!reduced && (
          <Button
            title={t(playing ? 'Pause credits' : 'Play credits')}
            variant="secondary"
            onPress={() => {
              if (finished) restart();
              else setPlaying(!playing);
            }}
          />
        )}
        <ScrollView
          ref={scroll}
          style={{
            height: viewport,
            borderRadius: darkTheme.radii.control,
            backgroundColor: darkTheme.color.background,
          }}
          accessibilityLabel={t('Credit roll')}
          testID="credit-roll"
          onContentSizeChange={(_, height) => {
            content.current = height;
          }}
          onScrollBeginDrag={() => setPlaying(false)}
          onScroll={(event) => {
            const next = event.nativeEvent.contentOffset.y;
            // A manual wheel or scrollbar move takes over the roll.
            if (!playing || reduced || Math.abs(next - offset.current) > 12) {
              offset.current = next;
              setPlaying(false);
            }
          }}
          scrollEventThrottle={16}
          nestedScrollEnabled
        >
          <View style={{ gap: 28, paddingVertical: 28, paddingHorizontal: 12 }}>
            {departments.map(([department, roles]) => (
              <View key={department} style={{ alignItems: 'center', gap: 14 }}>
                <Text
                  accessibilityRole="header"
                  style={{
                    color: darkTheme.color.primary,
                    fontSize: 20,
                    fontWeight: '700',
                    textAlign: 'center',
                  }}
                >
                  {t(department)}
                </Text>
                {roles.map((role) => (
                  <Animated.View
                    key={role}
                    testID={role === 'Founder' ? 'founder-credit' : undefined}
                    style={{
                      alignItems: 'center',
                      gap: 3,
                      ...(role === 'Founder' && founderOffset
                        ? { transform: [{ translateX: founderOffset }] }
                        : {}),
                    }}
                  >
                    <Text
                      style={{
                        color: darkTheme.color.muted,
                        textAlign: 'center',
                      }}
                    >
                      {t(role)}
                    </Text>
                    <Text
                      style={{
                        color: darkTheme.color.text,
                        fontSize: 18,
                        fontWeight: '700',
                        textAlign: 'center',
                      }}
                    >
                      {creator}
                    </Text>
                  </Animated.View>
                ))}
              </View>
            ))}
            <View style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Text
                accessibilityRole="header"
                style={{
                  color: darkTheme.color.primary,
                  fontSize: 24,
                  fontWeight: '700',
                  textAlign: 'center',
                }}
              >
                {t('The end')}
              </Text>
            </View>
          </View>
        </ScrollView>
      </ConfirmDialog>
    </>
  );
}
