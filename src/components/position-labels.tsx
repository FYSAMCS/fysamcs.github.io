import { View } from 'react-native';
import { positionTitle, type PositionName } from '../features/club/positions';
import { useLanguage } from '../locales/provider';
import { BetaTesterBadge } from './beta-tester-badge';
import { FounderBadge } from './founder-badge';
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

const betaTesterTitles = new Set([
  'beta tester',
  'beta 测试人员',
  'beta 測試人員',
]);

export function PositionLabels({
  positions,
}: {
  positions: LabeledPosition[];
}) {
  const { language } = useLanguage();
  if (!positions.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {positions.map((position) => {
        const key =
          'position_id' in position ? position.position_id : position.id;
        const label = positionTitle(position, language);
        const titles = [position.title, position.title_zh].map(
          (title) => title?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '',
        );
        if (titles.some((title) => founderTitles.has(title)))
          return <FounderBadge key={key} label={label} />;
        if (titles.some((title) => betaTesterTitles.has(title)))
          return <BetaTesterBadge key={key} label={label} />;
        return <Badge key={key} label={label} />;
      })}
    </View>
  );
}
