import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { recognizeText, isOcrAvailable } from '../modules/receipt-ocr';
import { parseReceipt, rowsFromBoxes, type ParsedReceipt } from './receiptParser';

export { isOcrAvailable };

export type ScanResult = ParsedReceipt & { imageUri: string; rawLines: string[] };

/** Abre la cámara o la galería. Devuelve null si el usuario cancela. */
export async function pickReceipt(source: 'camera' | 'library'): Promise<{ uri: string; width: number; height: number } | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Para hacer la foto necesito acceso a la cámara. Puedes darlo en Ajustes > Repartir la cuenta.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

/** Deja la imagen derecha (aplica la orientación EXIF) y con un tamaño razonable. */
async function normalize(img: { uri: string; width: number; height: number }): Promise<string> {
  const MAX = 3000;
  const ctx = ImageManipulator.manipulate(img.uri);
  const long = Math.max(img.width, img.height);
  if (long > MAX) {
    if (img.width >= img.height) ctx.resize({ width: MAX });
    else ctx.resize({ height: MAX });
  }
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return out.uri;
}

/** Foto -> texto (Apple Vision, en el iPhone) -> conceptos e importes. */
export async function readReceipt(img: { uri: string; width: number; height: number }): Promise<ScanResult> {
  const uri = await normalize(img);
  const boxes = await recognizeText(uri);
  const rawLines = rowsFromBoxes(boxes);
  return { ...parseReceipt(rawLines), imageUri: uri, rawLines };
}
