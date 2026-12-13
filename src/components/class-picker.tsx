import { useState } from 'react';
import { parseClass } from '../lib/school-class';
import { useLanguage } from '../locales/provider';
import { Choices } from './form-controls';
import { Body } from './ui';
export function ClassPicker({
  value,
  onChange,
  legacy,
}: {
  value: string;
  onChange: (value: string) => void;
  legacy: string;
}) {
  const { language, t } = useLanguage(),
    zh = language === 'zh',
    current = parseClass(value);
  const [year, setYear] = useState(current?.year ?? ''),
    [stream, setStream] = useState(current?.stream ?? '');
  const senior = year.startsWith('S');
  return (
    <>
      <Body>
        {t('Class')} ·{' '}
        {current
          ? current.zh + ' / ' + current.code
          : legacy
            ? (zh
                ? '请重新选择，原班级 '
                : 'Reselect your class. Previous class ') + legacy
            : zh
              ? '选择年级'
              : 'Choose year'}
      </Body>
      <Choices
        label={zh ? '年级' : 'Year'}
        value={year}
        items={['J1', 'J2', 'J3', 'S1', 'S2', 'S3'].map((v, i) => [
          v,
          zh ? ['初一', '初二', '初三', '高一', '高二', '高三'][i]! : v,
        ])}
        onChange={(v) => {
          if (v !== year) {
            setYear(v);
            setStream('');
            onChange('');
          }
        }}
      />
      {senior && (
        <Choices
          label={zh ? '科系' : 'Stream'}
          value={stream}
          items={[
            ['S', zh ? '理科' : 'Science'],
            ['AC', zh ? '文商' : 'Arts & Commerce'],
          ]}
          onChange={(v) => {
            if (v !== stream) {
              setStream(v);
              onChange('');
            }
          }}
        />
      )}
      {!!year && (!senior || !!stream) && (
        <Choices
          label={t('Class')}
          value={current?.number ?? ''}
          items={Array.from({ length: stream === 'S' ? 4 : 15 }, (_, i) => [
            String(i + 1),
            stream + (i + 1),
          ])}
          onChange={(n) => onChange(parseClass(year + stream + n)!.code)}
        />
      )}
    </>
  );
}
