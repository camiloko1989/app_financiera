import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { writeAdviceTexts } from '@/application/llm';
import { db } from '@/data/db';

/**
 * Al enfocar la pantalla pide la redacción natural de los consejos que aún no la tienen.
 * No bloquea: la tarjeta muestra el mensaje modelo y cambia cuando llega el texto.
 */
export function useAdviceTexts() {
  useFocusEffect(
    useCallback(() => {
      void writeAdviceTexts(db);
    }, []),
  );
}
