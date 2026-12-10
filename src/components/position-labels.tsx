import { Animated, View } from 'react-native';
import { positionTitle, type PositionName } from '../features/club/positions';
import { useLanguage } from '../locales/provider';
import { useGlitchOffset } from './motion';
import { Badge } from './ui';

type LabeledPosition = PositionName &
  ({ id: string } | { position_id: string });

const founderTitles = new Set([
  'founder',
  '创办人',
  '創辦人',
  '创始人',
  '創始人',
]);

function FounderBadge({ label }: { label: string }) {
  const offset = useGlitchOffset();
  return (
    <Animated.View
      testID="founder-position"
      style={offset ? { transform: [{ translateX: offset }] } : undefined}
    >
      <Badge label={label} />
    </Animated.View>
  );
}

export function PositionLabels({
  positions,
  animateFounder = false,
}: {
  positions: LabeledPosition[];
  animateFounder?: boolean;
}) {
  const { language } = useLanguage();
  if (!positions.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {positions.map((position) => {
        const key =
          'position_id' in position ? position.position_id : position.id;
        const label = positionTitle(position, language);
        const founder = [position.title, position.title_zh].some((title) =>
          founderTitles.has(title?.trim().toLowerCase() ?? ''),
        );
        return animateFounder && founder ? (
          <FounderBadge key={key} label={label} />
        ) : (
          <Badge key={key} label={label} />
        );
      })}
    </View>
  );
}
