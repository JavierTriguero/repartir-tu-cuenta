import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  type Bill,
  blankBill,
  calc,
  cents,
  consumers,
  eur,
  num,
  personName,
  sampleBill,
  sc,
  summary,
  toField,
  uid,
} from './src/split';
import { isOcrAvailable, pickReceipt, readReceipt } from './src/scan';
import { parseReceipt, type ParsedReceipt } from './src/receiptParser';
import { C, F } from './src/theme';

const KEY = 'repartir-cuenta-v1';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Main />
    </SafeAreaProvider>
  );
}

type ScanState =
  | { kind: 'idle' }
  | { kind: 'busy'; uri?: string }
  | { kind: 'ok'; uri?: string; msg: string }
  | { kind: 'error'; uri?: string; msg: string };

function Main() {
  const insets = useSafeAreaInsets();
  const [bill, setBill] = useState<Bill>(sampleBill);
  const [loaded, setLoaded] = useState(false);
  const [scan, setScan] = useState<ScanState>({ kind: 'idle' });
  const [newPerson, setNewPerson] = useState('');
  const [copied, setCopied] = useState(false);
  const [ticketText, setTicketText] = useState('');
  const history = useRef<Bill[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  // Cargar y guardar en el iPhone
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => {
        if (!s) return;
        const b = JSON.parse(s) as Bill;
        if (Array.isArray(b?.people) && b.people.length) setBill({ ...blankBill(), ...b });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => AsyncStorage.setItem(KEY, JSON.stringify(bill)).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [bill, loaded]);

  /** Cambio con deshacer (botones, borrar, añadir…) */
  const act = (fn: (b: Bill) => Bill) =>
    setBill((prev) => {
      history.current.push(prev);
      if (history.current.length > 60) history.current.shift();
      setCanUndo(true);
      return { ...fn(prev), sample: false };
    });
  /** Cambio mientras se escribe (sin entrada en el historial por cada tecla) */
  const pending = useRef<Bill | null>(null);
  const edit = (fn: (b: Bill) => Bill) => {
    // la primera tecla tras entrar en un campo guarda el estado anterior para Deshacer
    if (pending.current) {
      history.current.push(pending.current);
      if (history.current.length > 60) history.current.shift();
      pending.current = null;
      setCanUndo(true);
    }
    setBill((prev) => ({ ...fn(prev), sample: false }));
  };
  const snapshotOnFocus = () => {
    pending.current = bill;
  };

  const undo = () => {
    const prev = history.current.pop();
    if (prev) setBill(prev);
    setCanUndo(history.current.length > 0);
  };
  const reset = () =>
    Alert.alert('¿Empezar una cuenta nueva?', 'Se borra la cuenta actual. Puedes recuperarla con Deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Empezar de cero',
        style: 'destructive',
        onPress: () => {
          act(() => blankBill());
          setScan({ kind: 'idle' });
        },
      },
    ]);

  const result = useMemo(() => calc(bill), [bill]);

  /** Mete en la cuenta lo leído de un ticket (foto o texto pegado). */
  function applyReceipt(r: ParsedReceipt, uri: string | undefined, fromText: boolean) {
      if (!r.items.length) {
        setScan({
          kind: 'error',
          uri,
          msg: fromText
            ? 'No he encontrado productos con precio en el texto pegado. Comprueba que has copiado el ticket entero.'
            : 'No he encontrado productos con precio. Prueba con una foto más cerca, recta y con buena luz, o añádelos a mano.',
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        return;
      }
      act((b) => {
        const fromSample = b.sample;
        const people = fromSample ? blankBill().people : b.people;
        return {
          ...b,
          people,
          payer: fromSample ? people[0].id : b.payer,
          tip: fromSample ? '0' : b.tip,
          title: fromSample || !b.title ? (r.merchant ?? '') : b.title,
          mode: 'items',
          ticketTotal: r.total ? toField(r.total) : '',
          items: r.items.map((it) => ({
            id: uid(),
            name: (it.qty > 1 ? `${it.qty}× ` : '') + it.name,
            price: toField(it.amount),
            who: [],
          })),
        };
      });
      const sum = Math.round(r.items.reduce((a, x) => a + x.amount, 0) * 100);
      const tk = r.total ? Math.round(r.total * 100) : 0;
      const check = tk
        ? tk === sum
          ? `Suman ${eur(sum)}: cuadra con el total del ticket.`
          : `Suman ${eur(sum)} pero el ticket dice ${eur(tk)}: revisa los precios.`
        : `Suman ${eur(sum)}.`;
      setScan({ kind: 'ok', uri, msg: `He leído ${r.items.length} conceptos. ${check} Ahora marca quién tomó qué.` });
      Haptics.notificationAsync(tk && tk !== sum ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  async function doScan(source: 'camera' | 'library') {
    let img: Awaited<ReturnType<typeof pickReceipt>> = null;
    try {
      img = await pickReceipt(source);
      if (!img) return;
      setScan({ kind: 'busy', uri: img.uri });
      const r = await readReceipt(img);
      applyReceipt(r, r.imageUri, false);
    } catch (e) {
      setScan({ kind: 'error', uri: img?.uri, msg: e instanceof Error ? e.message : 'No se pudo leer la foto.' });
    }
  }

  function readPastedText() {
    if (!ticketText.trim()) {
      setScan({ kind: 'error', msg: 'Pega primero el texto del ticket en el cuadro.' });
      return;
    }
    applyReceipt(parseReceipt(ticketText.split(/\r?\n/)), undefined, true);
  }

  const addPerson = () => {
    const name = newPerson.trim();
    if (!name) return;
    act((b) => ({ ...b, people: [...b.people, { id: uid(), name }] }));
    setNewPerson('');
  };

  const shareSummary = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await Share.share({ message: summary(bill) });
    } catch {}
  };
  const copySummary = async () => {
    await Clipboard.setStringAsync(summary(bill));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const payerName = personName(bill, bill.payer);
  const maxTotal = Math.max(1, ...result.rows.map((r) => r.total));
  const owed = result.rows.filter((r) => r.id !== bill.payer).reduce((a, r) => a + r.total, 0);
  const tk = bill.mode === 'items' ? cents(bill.ticketTotal) : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.wine }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, paddingHorizontal: 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Cabecera */}
        <View style={s.header}>
          <Text style={s.h1} accessibilityRole="header">
            Repartir la cuenta
          </Text>
          <Text style={s.lead}>Uno paga, los demás le deben. Apunta quién tomó qué y te digo cuánto pone cada uno.</Text>
          <View style={s.row}>
            <Btn label="Deshacer" ghost disabled={!canUndo} onPress={undo} />
            <Btn label="Cuenta nueva" ghost onPress={reset} />
          </View>
          {bill.sample && <Text style={s.sampleNote}>Cargado con un ejemplo para que veas cómo funciona.</Text>}
        </View>

        {/* Foto del ticket */}
        {(
          <View style={[s.card, { backgroundColor: C.coral }]}>
            <Text style={[s.h2, { color: '#fff' }]}>{isOcrAvailable ? 'Foto del ticket' : 'Texto del ticket'}</Text>
            <Text style={[s.hint, { color: '#fff' }]}>
              {isOcrAvailable
                ? 'Haz una foto al ticket y apunto los productos y precios. Se lee en tu iPhone, sin enviar nada a internet.'
                : 'Copia el texto del ticket (en Fotos: mantén pulsado sobre el texto, «Seleccionar todo» y «Copiar») y pégalo en el cuadro.'}
            </Text>
            {isOcrAvailable && (
              <View style={[s.row, { marginBottom: 12 }]}>
                <Btn label="Hacer foto" light disabled={scan.kind === 'busy'} onPress={() => doScan('camera')} />
                <Btn label="Elegir de la galería" outline disabled={scan.kind === 'busy'} onPress={() => doScan('library')} />
              </View>
            )}
            <TextInput
              style={s.pasteBox}
              value={ticketText}
              onChangeText={setTicketText}
              multiline
              placeholder="Pega aquí el texto del ticket"
              placeholderTextColor="#9a8a8e"
              textAlignVertical="top"
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel="Texto del ticket"
            />
            <View style={[s.row, { marginTop: 10 }]}>
              <Btn label="Leer texto" light disabled={scan.kind === 'busy'} onPress={readPastedText} />
              {ticketText ? <Btn label="Borrar" outline onPress={() => setTicketText('')} /> : null}
            </View>
            {scan.kind !== 'idle' && (
              <View style={s.scanStatus}>
                {scan.uri ? <Image source={{ uri: scan.uri }} style={s.thumb} /> : null}
                {scan.kind === 'busy' && <ActivityIndicator color="#fff" />}
                <Text style={[s.scanText, scan.kind === 'error' && s.scanErr]}>
                  {scan.kind === 'busy' ? 'Leyendo el ticket…' : scan.msg}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Personas */}
        <View style={s.card}>
          <Text style={s.h2}>¿Quiénes sois?</Text>
          <Text style={s.hint}>Toca «¿Pagó?» en la persona que pagó la cuenta entera.</Text>
          <Text style={s.label}>Nombre del plan</Text>
          <TextInput
            style={[s.input, { marginBottom: 14 }]}
            value={bill.title}
            placeholder="Cena, cumpleaños, viaje…"
            placeholderTextColor={C.mute}
            onFocus={snapshotOnFocus}
            onChangeText={(t) => edit((b) => ({ ...b, title: t }))}
          />
          {bill.people.map((p, i) => {
            const isPayer = p.id === bill.payer;
            return (
              <View key={p.id} style={s.personRow}>
                <TextInput
                  style={[s.input, s.grow]}
                  value={p.name}
                  placeholder={`Persona ${i + 1}`}
                  placeholderTextColor={C.mute}
                  onFocus={snapshotOnFocus}
                  onChangeText={(t) => edit((b) => ({ ...b, people: b.people.map((x) => (x.id === p.id ? { ...x, name: t } : x)) }))}
                  accessibilityLabel={`Nombre de la persona ${i + 1}`}
                />
                <Pressable
                  style={[s.payBtn, isPayer && s.payBtnOn]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    act((b) => ({ ...b, payer: p.id }));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPayer }}
                >
                  <Text style={[s.payTxt, isPayer && { color: '#fff' }]}>{isPayer ? 'Pagó' : '¿Pagó?'}</Text>
                </Pressable>
                <IconX
                  label={`Quitar a ${personName(bill, p.id)}`}
                  disabled={bill.people.length < 2}
                  onPress={() =>
                    act((b) => {
                      const people = b.people.filter((x) => x.id !== p.id);
                      return {
                        ...b,
                        people,
                        payer: b.payer === p.id ? people[0].id : b.payer,
                        items: b.items.map((it) => ({ ...it, who: it.who.filter((w) => w !== p.id) })),
                      };
                    })
                  }
                />
              </View>
            );
          })}
          <View style={[s.personRow, { marginTop: 6 }]}>
            <TextInput
              style={[s.input, s.grow]}
              value={newPerson}
              placeholder="Añadir persona"
              placeholderTextColor={C.mute}
              onChangeText={setNewPerson}
              onSubmitEditing={addPerson}
              returnKeyType="done"
              submitBehavior="submit"
            />
            <Btn label="Añadir" dark onPress={addPerson} />
          </View>
        </View>

        {/* Modo y conceptos */}
        <View style={s.card}>
          <Text style={s.h2}>¿Cómo repartimos?</Text>
          <Text style={s.hint}>Por consumo: cada cosa la pagan quienes la tomaron. A partes iguales: el total entre todos.</Text>
          <View style={s.seg}>
            {(['items', 'equal'] as const).map((m) => (
              <Pressable
                key={m}
                style={[s.segBtn, bill.mode === m && s.segOn]}
                onPress={() =>
                  bill.mode !== m &&
                  act((b) => {
                    if (m === 'equal' && !b.total) {
                      const c = b.items.reduce((a, it) => a + sc(it.price), 0);
                      if (c > 0) return { ...b, mode: m, total: toField(c / 100) };
                    }
                    return { ...b, mode: m };
                  })
                }
                accessibilityRole="button"
                accessibilityState={{ selected: bill.mode === m }}
              >
                <Text style={s.segTxt}>{m === 'items' ? 'Por consumo' : 'A partes iguales'}</Text>
              </Pressable>
            ))}
          </View>

          {bill.mode === 'items' ? (
            <>
              {bill.items.map((it, i) => {
                const c = sc(it.price);
                const n = consumers(bill, it).length;
                const allSel = it.who.filter((w) => bill.people.some((p) => p.id === w)).length === 0;
                return (
                  <View key={it.id} style={s.item}>
                    <View style={s.personRow}>
                      <TextInput
                        style={[s.input, s.grow]}
                        value={it.name}
                        placeholder="Plato o bebida"
                        placeholderTextColor={C.mute}
                        onFocus={snapshotOnFocus}
                        onChangeText={(t) => edit((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, name: t } : x)) }))}
                        accessibilityLabel={`Concepto ${i + 1}`}
                      />
                      <TextInput
                        style={[s.input, s.price]}
                        value={it.price}
                        placeholder="0,00"
                        placeholderTextColor={C.mute}
                        keyboardType="numbers-and-punctuation"
                        onFocus={snapshotOnFocus}
                        onChangeText={(t) => edit((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, price: t } : x)) }))}
                        accessibilityLabel={`Precio de ${it.name || `concepto ${i + 1}`}`}
                      />
                      <IconX label="Borrar concepto" onPress={() => act((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) }))} />
                    </View>
                    <View style={s.chips}>
                      <Chip label="Todos" on={allSel} onPress={() => act((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, who: [] } : x)) }))} />
                      {bill.people.map((p) => (
                        <Chip
                          key={p.id}
                          label={personName(bill, p.id)}
                          on={it.who.includes(p.id)}
                          onPress={() =>
                            act((b) => ({
                              ...b,
                              items: b.items.map((x) => {
                                if (x.id !== it.id) return x;
                                let who = x.who.includes(p.id) ? x.who.filter((w) => w !== p.id) : [...x.who, p.id];
                                if (who.length === b.people.length) who = [];
                                return { ...x, who };
                              }),
                            }))
                          }
                        />
                      ))}
                    </View>
                    <Text style={s.each}>
                      {c ? `${n === 1 ? 'Lo paga 1 persona' : `${n} personas`} · ${eur(Math.round(c / n))} cada una` : 'Pon el precio'}
                    </Text>
                  </View>
                );
              })}
              <Btn
                label="Añadir plato o bebida"
                dark
                onPress={() => act((b) => ({ ...b, items: [...b.items, { id: uid(), name: '', price: '', who: [] }] }))}
              />
            </>
          ) : (
            <>
              <Text style={s.label}>Total de la cuenta (€)</Text>
              <TextInput
                style={[s.input, s.big]}
                value={bill.total}
                placeholder="0,00"
                placeholderTextColor={C.mute}
                keyboardType="decimal-pad"
                onFocus={snapshotOnFocus}
                onChangeText={(t) => edit((b) => ({ ...b, total: t }))}
              />
            </>
          )}
        </View>

        {/* Propina */}
        <View style={s.card}>
          <Text style={s.h2}>Propina</Text>
          <Text style={s.hint}>Se reparte según lo que consumió cada uno.</Text>
          <View style={[s.row, { alignItems: 'center' }]}>
            {[0, 5, 10].map((v) => (
              <Chip key={v} label={`${v} %`} on={num(bill.tip) === v} onPress={() => act((b) => ({ ...b, tip: String(v) }))} />
            ))}
            <TextInput
              style={[s.input, { width: 80, textAlign: 'right' }]}
              value={bill.tip}
              keyboardType="decimal-pad"
              onFocus={snapshotOnFocus}
              onChangeText={(t) => edit((b) => ({ ...b, tip: t }))}
              accessibilityLabel="Propina en porcentaje"
            />
            <Text style={{ fontSize: 16, color: C.ink }}>%</Text>
          </View>
        </View>

        {/* Ticket con el resultado */}
        <View style={s.ticket} accessibilityLiveRegion="polite">
          <Text style={s.tt}>{bill.title || 'La cuenta'}</Text>
          <Text style={s.td}>{new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          {bill.mode === 'items' ? (
            bill.items
              .filter((it) => sc(it.price))
              .map((it) => <Line key={it.id} l={it.name || 'Sin nombre'} r={eur(sc(it.price))} />)
          ) : (
            <Line l="Cuenta a partes iguales" r={eur(result.sub)} />
          )}
          <View style={s.dash} />
          <Line l="Subtotal" r={eur(result.sub)} small />
          {result.tipC > 0 && <Line l={`Propina ${num(bill.tip).toLocaleString('es-ES')} %`} r={eur(result.tipC)} small />}
          <Line l="TOTAL" r={eur(result.total)} strong />
          {tk > 0 && result.sub > 0 && tk === result.sub && <Line l="Cuadra con el ticket" r="✓" small />}
          <View style={s.dash} />
          <Text style={s.paid}>
            Pagó <Text style={{ color: C.coralDark, fontWeight: '700' }}>{payerName}</Text> · cada uno pone:
          </Text>
          {result.rows.map((r) => {
            const me = r.id === bill.payer;
            return (
              <View key={r.id} style={s.pp}>
                <View style={s.ppTop}>
                  <Text style={s.ppName}>{personName(bill, r.id)}</Text>
                  <Text style={s.amt}>{eur(r.total)}</Text>
                </View>
                <View style={s.bar}>
                  <View style={[s.barFill, { width: `${(r.total / maxTotal) * 100}%`, backgroundColor: me ? C.coral : C.wine }]} />
                </View>
                <Text style={[s.note, me && { color: C.coralDark, fontWeight: '600' }]}>
                  {me ? `Pagó ${eur(result.total)} · recupera ${eur(owed)}` : `Le debe a ${payerName}`}
                  {r.tip ? ` · incluye ${eur(r.tip)} de propina` : ''}
                </Text>
              </View>
            );
          })}
          {bill.mode === 'items' && !result.sub && <Text style={s.warn}>Añade al menos un precio para ver el reparto.</Text>}
          {tk > 0 && result.sub > 0 && tk !== result.sub && (
            <Text style={s.warn}>
              La suma de los conceptos ({eur(result.sub)}) no cuadra con el total impreso en el ticket ({eur(tk)}). Revisa los precios.
            </Text>
          )}
        </View>

        <View style={[s.row, { marginTop: 24 }]}>
          <Btn label="Enviar al grupo" coral grow onPress={shareSummary} />
          <Btn label={copied ? 'Copiado' : 'Copiar'} outline onPress={copySummary} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ---------- piezas ---------- */

function Btn(p: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  ghost?: boolean;
  outline?: boolean;
  light?: boolean;
  dark?: boolean;
  coral?: boolean;
  grow?: boolean;
}) {
  return (
    <Pressable
      onPress={p.onPress}
      disabled={p.disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!p.disabled }}
      style={({ pressed }) => [
        s.btn,
        p.ghost && s.btnGhost,
        p.outline && s.btnOutline,
        p.light && { backgroundColor: '#fff' },
        p.dark && { backgroundColor: C.ink },
        p.coral && { backgroundColor: C.coral },
        p.grow && { flex: 1 },
        (pressed || p.disabled) && { opacity: p.disabled ? 0.45 : 0.75 },
      ]}
    >
      <Text style={[s.btnTxt, p.light && { color: C.wineDark }, (p.dark || p.coral || p.ghost || p.outline) && { color: '#fff' }]}>{p.label}</Text>
    </Pressable>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={4}>
      <Text style={[s.chipTxt, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function IconX({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.x, disabled && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={s.xTxt}>×</Text>
    </Pressable>
  );
}

function Line({ l, r, small, strong }: { l: string; r: string; small?: boolean; strong?: boolean }) {
  return (
    <View style={s.ln}>
      <Text style={[s.lnTxt, small && s.lnSmall, strong && s.lnStrong, { flex: 1 }]}>{l}</Text>
      <Text style={[s.lnTxt, small && s.lnSmall, strong && s.lnStrong]}>{r}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { marginBottom: 16 },
  h1: { color: '#fff', fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  lead: { color: C.blush, fontSize: 16, lineHeight: 22, marginTop: 6, marginBottom: 14 },
  sampleNote: { color: C.blush, fontSize: 13, marginTop: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 18, marginBottom: 14 },
  h2: { fontSize: 20, fontWeight: '700', color: C.ink, marginBottom: 4 },
  hint: { fontSize: 14, color: C.mute, marginBottom: 14, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', color: C.ink, marginBottom: 6 },
  input: {
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.soft,
    fontSize: 16,
    color: C.ink,
  },
  grow: { flex: 1, flexBasis: 0 },
  price: { width: 96, flexShrink: 0, textAlign: 'right' },
  big: { fontSize: 22, fontWeight: '600', textAlign: 'right' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  payBtn: { minHeight: 46, minWidth: 86, alignItems: 'center', paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  payBtnOn: { backgroundColor: C.coral, borderColor: C.coral },
  payTxt: { fontSize: 14, fontWeight: '600', color: C.ink },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  xTxt: { fontSize: 26, color: C.mute, lineHeight: 28 },
  btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#ffffff66', borderRadius: 999, minHeight: 44 },
  btnOutline: { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#ffffffaa' },
  btnTxt: { fontSize: 16, fontWeight: '700', color: '#fff' },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 999, padding: 4, marginBottom: 16, alignSelf: 'flex-start' },
  segBtn: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center' },
  segOn: { backgroundColor: C.card, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segTxt: { fontSize: 15, fontWeight: '600', color: C.ink },
  item: { borderWidth: 1.5, borderColor: C.line, borderRadius: 14, padding: 12, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipTxt: { fontSize: 14, color: C.ink },
  each: { fontSize: 13, color: C.mute, marginTop: 8 },
  pasteBox: {
    minHeight: 120,
    maxHeight: 260,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: C.ink,
    fontFamily: F.mono,
  },
  scanStatus: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  thumb: { width: 54, height: 72, borderRadius: 6, backgroundColor: '#fff' },
  scanText: { flex: 1, color: '#fff', fontSize: 15, lineHeight: 21 },
  scanErr: { backgroundColor: '#fff', color: '#8a1c00', borderRadius: 8, padding: 8, overflow: 'hidden' },
  ticket: {
    backgroundColor: C.paper,
    borderRadius: 6,
    padding: 22,
    marginTop: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
  },
  tt: { fontSize: 24, fontWeight: '800', color: C.ink, textAlign: 'center' },
  td: { color: '#7a6a6d', textAlign: 'center', marginTop: 4, marginBottom: 14, fontFamily: F.mono },
  ln: { flexDirection: 'row', gap: 12, paddingVertical: 2 },
  lnTxt: { fontFamily: F.mono, fontSize: 14, color: C.ink },
  lnSmall: { color: '#7a6a6d', fontSize: 13 },
  lnStrong: { fontSize: 19, fontWeight: '700' },
  dash: { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9bcbf', marginVertical: 12 },
  paid: { textAlign: 'center', fontSize: 15, color: C.ink, marginBottom: 4 },
  pp: { paddingVertical: 10, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#e1d6d8' },
  ppTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  ppName: { fontSize: 16, fontWeight: '600', color: C.ink, flexShrink: 1 },
  amt: { fontSize: 22, fontWeight: '800', color: C.ink },
  bar: { height: 6, backgroundColor: '#efe6e8', borderRadius: 3, marginTop: 6, marginBottom: 4, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  note: { fontSize: 13, color: '#7a6a6d' },
  warn: { backgroundColor: '#fff1e0', color: '#8a4a00', borderRadius: 8, padding: 10, fontSize: 13, marginTop: 10, overflow: 'hidden' },
});
