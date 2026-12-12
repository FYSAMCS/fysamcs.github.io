import { useEffect, useRef, useState } from 'react';
import type { InputHandle } from '../../components/ui';
import { useLanguage } from '../../locales/provider';

type FieldName = 'email' | 'password' | 'code';

export function useFieldProblem() {
  const { t } = useLanguage();
  const [problem, setProblem] = useState<{
    field: FieldName;
    message: string;
  }>();
  const email = useRef<InputHandle>(null);
  const password = useRef<InputHandle>(null);
  const code = useRef<InputHandle>(null);
  useEffect(() => {
    if (problem) ({ email, password, code })[problem.field].current?.focus();
  }, [problem]);
  return {
    password,
    clear: () => setProblem(undefined),
    report: (field: FieldName, message: string) =>
      setProblem({ field, message }),
    bind(field: FieldName, change: (text: string) => void) {
      return {
        inputRef: { email, password, code }[field],
        error: problem?.field === field ? t(problem.message) : undefined,
        onChangeText: (text: string) => {
          if (problem?.field === field) setProblem(undefined);
          change(text);
        },
      };
    },
  };
}
