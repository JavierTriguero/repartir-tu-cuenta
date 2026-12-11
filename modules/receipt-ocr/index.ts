import { requireOptionalNativeModule } from 'expo';
import type { TextBox } from '../../src/receiptParser';

type ReceiptOcrNative = { recognize(uri: string): Promise<TextBox[]> };

// null en Expo Go, Android o web: la app sigue funcionando sin la lectura de tickets
const native = requireOptionalNativeModule<ReceiptOcrNative>('ReceiptOcr');

export const isOcrAvailable = native != null;

export async function recognizeText(uri: string): Promise<TextBox[]> {
  if (!native) throw new Error('La lectura de tickets solo está disponible en la app de iPhone.');
  return native.recognize(uri);
}
