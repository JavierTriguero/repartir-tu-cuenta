import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  ScrollView,
  Share,
  Text,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { type Bill, blankBill, calc, cents, consumers, eur, num, personName, personRequest, type Round, sampleBill, sc, summary, toField, uid } from './src/split';
import { isOcrAvailable, pickReceipt, readReceipt } from './src/scan';
import { parseReceipt, type ParsedReceipt } from './src/receiptParser';
import { AVATAR, DARK, LIGHT } from './src/theme';
import { FadeIn, isMotionReduced, ScrollRevealProvider, Tap } from './src/anim';
import { Avatar, Banner, Chip, HeaderBtn, IconBtn, IconX, makeStyles, Section, Seg, type Theme, ThemeCtx, type ThemePref, ThemeSwitch, useT } from './src/ui';
import { type Pending, PasteScreen, PayScreen, PersonAssign, ReviewScreen, Sheet, StartScreen } from './src/screens';

const KEY = 'repartir-cuenta-v1';
const THEME_KEY = 'repartir-cuenta-tema';
const GROUPS_KEY = 'repartir-cuenta-grupos';
const ROUNDS: { v: Round; label: string }[] = [
  { v: 0, label: 'Exacto' },
  { v: 50, label: 'A 0,50 €' },
  { v: 100, label: 'A 1 €' },
];

/** Grupo guardado: los de siempre, para que la segunda salida empiece en segundos. */
type Group = { id: string; name: string; people: string[] };
const TIPS = [0, 5, 10];

export default function App() {
  const system = useColorScheme();
  const [pref, setPref] = useState<ThemePref>('system');

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((v) => {
        if (v === 'system' || v === 'light' || v === 'dark') setPref(v);
      })
      .catch(() => {});
  }, []);

  const dark = pref === 'system' ? system === 'dark' : pref === 'dark';
  const theme = useMemo<Theme>(() => {
    const C = dark ? DARK : LIGHT;
    return {
      C,
      s: makeStyles(C),
      dark,
      pref,
      choosePref: (next) => {
        if (next === pref) return;
        setPref(next);
        AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
        Haptics.selectionAsync().catch(() => {});
      },
    };
  }, [dark, pref]);

  return (
    <SafeAreaProvider>
      <ThemeCtx.Provider value={theme}>
        <Main />
      </ThemeCtx.Provider>
    </SafeAreaProvider>
  );
}

type Screen = 'start' | 'paste' | 'review' | 'bill' | 'pay';

/** Confirmación que también funciona en la versión web (Alert no hace nada allí). */
function confirm(title: string, msg: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${msg}`)) onOk();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancelar', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

/** Anima el siguiente cambio de diseño en el móvil (en web no hace nada). */
const smooth = () => {
  if (Platform.OS !== 'web' && !isMotionReduced()) LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
};

/** Un ticket leído (foto o texto) -> platos pendientes de revisar. */
function toPending(r: ParsedReceipt, uri?: string): Pending {
  return {
    items: r.items.map((it) => ({ id: uid(), name: (it.qty > 1 ? `${it.qty}× ` : '') + it.name, cents: Math.round(it.amount * 100) })),
    total: r.total ? Math.round(r.total * 100) : 0,
    merchant: r.merchant ?? undefined,
    uri,
  };
}

/** ¿Tiene la cuenta guardada algo con lo que seguir? */
const hasContent = (b: Bill) => !b.sample && (b.items.some((it) => it.name.trim() || sc(it.price)) || cents(b.total) > 0);

function Main() {
  const { C, s, dark } = useT();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();

  const [bill, setBill] = useState<Bill>(blankBill);
  const [loaded, setLoaded] = useState(false);
  const [screen, setScreen] = useState<Screen>('start');
  const [fromBill, setFromBill] = useState(false); // la pantalla de inicio se abrió desde una cuenta (para importar otro ticket)

  const [pending, setPending] = useState<Pending | null>(null);
  const [ticketText, setTicketText] = useState('');
  const [pasteErr, setPasteErr] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanErr, setScanErr] = useState('');

  const [newPerson, setNewPerson] = useState('');
  const [copied, setCopied] = useState(false);
  const [assignBy, setAssignBy] = useState<'item' | 'person'>('item');
  const [sel, setSel] = useState('');
  const [note, setNote] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [tipOther, setTipOther] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);

  const history = useRef<Bill[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  // Hasta dónde se ha visto del scroll: las secciones aparecen al llegar a ellas
  const [seenBottom, setSeenBottom] = useState(winH);
  const seenRef = useRef(winH);
  const [bodyY, setBodyY] = useState(0);
  const seen = (bottom: number) => {
    if (bottom > seenRef.current + 30) {
      seenRef.current = bottom;
      setSeenBottom(bottom);
    }
  };

  // Cargar y guardar en el iPhone
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const b = JSON.parse(raw) as Bill;
        if (Array.isArray(b?.people) && b.people.length) {
          const full = { ...blankBill(), ...b };
          setBill(full);
          if (hasContent(full)) setScreen('bill');
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => AsyncStorage.setItem(KEY, JSON.stringify(bill)).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [bill, loaded]);

  useEffect(() => {
    AsyncStorage.getItem(GROUPS_KEY)
      .then((raw) => {
        const g = raw ? (JSON.parse(raw) as Group[]) : [];
        if (Array.isArray(g)) setGroups(g.filter((x) => x && Array.isArray(x.people)));
      })
      .catch(() => {});
  }, []);
  const saveGroups = (next: Group[]) => {
    setGroups(next);
    AsyncStorage.setItem(GROUPS_KEY, JSON.stringify(next)).catch(() => {});
  };

  // La persona elegida en «por persona» tiene que existir
  useEffect(() => {
    if (!bill.people.some((p) => p.id === sel)) setSel(bill.people[0]?.id ?? '');
  }, [bill.people, sel]);

  /** Cambio con deshacer (botones, borrar, añadir…) */
  const act = (fn: (b: Bill) => Bill) => {
    smooth();
    setBill((prev) => {
      history.current.push(prev);
      if (history.current.length > 60) history.current.shift();
      setCanUndo(true);
      return { ...fn(prev), sample: false };
    });
  };
  /** Cambio mientras se escribe (sin entrada en el historial por cada tecla) */
  const pendingSnap = useRef<Bill | null>(null);
  const edit = (fn: (b: Bill) => Bill) => {
    if (pendingSnap.current) {
      history.current.push(pendingSnap.current);
      if (history.current.length > 60) history.current.shift();
      pendingSnap.current = null;
      setCanUndo(true);
    }
    setBill((prev) => ({ ...fn(prev), sample: false }));
  };
  const snapshotOnFocus = () => {
    pendingSnap.current = bill;
  };

  const undo = () => {
    const prev = history.current.pop();
    if (prev) setBill(prev);
    setCanUndo(history.current.length > 0);
  };

  const go = (next: Screen) => {
    smooth();
    setScreen(next);
  };

  const reset = () =>
    confirm('¿Empezar una cuenta nueva?', 'Se borra la cuenta actual. Puedes recuperarla desde la pantalla de inicio.', 'Empezar de cero', () => {
      act(() => blankBill());
      setPending(null);
      setTicketText('');
      setScanErr('');
      setSheetOpen(false);
      setFromBill(false);
      go('start');
    });

  const result = useMemo(() => calc(bill), [bill]);
  const color = (id: string) => AVATAR[Math.max(0, bill.people.findIndex((p) => p.id === id)) % AVATAR.length];

  /* ----- Ticket ----- */

  function gotReceipt(r: ParsedReceipt, uri: string | undefined, fromText: boolean) {
    if (!r.items.length) {
      const msg = fromText
        ? 'No he encontrado platos con precio en el texto pegado. Comprueba que has copiado el ticket entero.'
        : 'No he encontrado platos con precio. Prueba con una foto más cerca, recta y con buena luz, o pega el texto.';
      if (fromText) setPasteErr(msg);
      else setScanErr(msg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    setPending(toPending(r, uri));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    go('review');
  }

  async function doScan(source: 'camera' | 'library') {
    setScanErr('');
    try {
      const img = await pickReceipt(source);
      if (!img) return;
      setScanBusy(true);
      const r = await readReceipt(img);
      gotReceipt(r, r.imageUri, false);
    } catch (e) {
      setScanErr(e instanceof Error ? e.message : 'No se pudo leer la foto.');
    } finally {
      setScanBusy(false);
    }
  }

  function readPasted() {
    if (!ticketText.trim()) {
      setPasteErr('Pega primero el texto del ticket en el cuadro.');
      return;
    }
    setPasteErr('');
    gotReceipt(parseReceipt(ticketText.split(/\r?\n/)), undefined, true);
  }

  /** Pasa lo revisado a la cuenta y salta a asignar por persona. */
  function applyPending() {
    if (!pending) return;
    const p = pending;
    act((b) => {
      const base = b.sample ? blankBill() : b;
      return {
        ...base,
        title: base.title || p.merchant || '',
        mode: 'items',
        ticketTotal: p.total ? toField(p.total / 100) : '',
        items: p.items.map((it) => ({ id: uid(), name: it.name, price: toField(it.cents / 100), who: [] })),
      };
    });
    setPending(null);
    setTicketText('');
    setFromBill(false);
    setAssignBy('person');
    setSheetOpen(false);
    go('bill');
  }

  /* ----- Cuenta ----- */

  const addPerson = () => {
    const name = newPerson.trim();
    if (!name) return;
    act((b) => ({ ...b, people: [...b.people, { id: uid(), name }] }));
    setNewPerson('');
  };

  const removePerson = (id: string) =>
    act((b) => {
      const people = b.people.filter((x) => x.id !== id);
      return {
        ...b,
        people,
        payer: b.payer === id ? people[0].id : b.payer,
        guests: b.guests.filter((g) => g !== id),
        paid: b.paid.filter((g) => g !== id),
        items: b.items.map((it) => ({ ...it, who: it.who.filter((w) => w !== id) })),
      };
    });

  /** Partes iguales: el número de personas sube y baja sin pedir nombres. */
  const setCount = (n: number) =>
    act((b) => {
      let people = b.people;
      if (n > people.length) {
        people = [...people, ...Array.from({ length: n - people.length }, () => ({ id: uid(), name: '' }))];
      } else {
        while (people.length > n) {
          // quita primero, desde el final, a quien no tiene nombre; nunca a quien pagó
          let k = -1;
          for (let i = people.length - 1; i >= 0 && k < 0; i--) if (people[i].id !== b.payer && !people[i].name.trim()) k = i;
          for (let i = people.length - 1; i >= 0 && k < 0; i--) if (people[i].id !== b.payer) k = i;
          if (k < 0) break;
          people = people.filter((_, idx) => idx !== k);
        }
      }
      const ids = people.map((x) => x.id);
      return {
        ...b,
        people,
        guests: b.guests.filter((g) => ids.includes(g)),
        paid: b.paid.filter((g) => ids.includes(g)),
        items: b.items.map((it) => ({ ...it, who: it.who.filter((w) => ids.includes(w)) })),
      };
    });

  /** «Por persona»: marca o desmarca un plato para la persona elegida. */
  const togglePersonItem = (itemId: string) => {
    const it = bill.items.find((x) => x.id === itemId);
    if (!it) return;
    const cur = consumers(bill, it);
    const next = cur.includes(sel) ? cur.filter((x) => x !== sel) : [...cur, sel];
    if (!next.length) {
      setNote(`«${it.name || 'Este plato'}» lo tiene que pagar alguien: márcalo primero en otra persona.`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    setNote('');
    Haptics.selectionAsync().catch(() => {});
    act((b) => ({ ...b, items: b.items.map((x) => (x.id === itemId ? { ...x, who: next.length === b.people.length ? [] : next } : x)) }));
  };

  /** Invitar: su parte la reparte el resto (hace falta al menos otra persona que no sea invitada). */
  const toggleGuest = (id: string) => {
    const isGuest = bill.guests.includes(id);
    if (!isGuest && bill.guests.length + 1 >= bill.people.length) {
      setNote('Tiene que quedar alguien que pague: no se puede invitar a todos.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    setNote('');
    Haptics.selectionAsync().catch(() => {});
    act((b) => ({ ...b, guests: isGuest ? b.guests.filter((g) => g !== id) : [...b.guests, id] }));
  };

  const togglePaid = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    act((b) => ({ ...b, paid: b.paid.includes(id) ? b.paid.filter((g) => g !== id) : [...b.paid, id] }));
  };

  /** Un mensaje por persona, listo para WhatsApp/Mensajes (la app no mueve dinero). */
  const requestBizum = async (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await Share.share({ message: personRequest(bill, id) });
    } catch {}
  };

  /* Grupos guardados */
  const namedPeople = bill.people.map((p) => p.name.trim()).filter(Boolean);
  const groupKey = (names: string[]) => names.join('|').toLowerCase();
  const canSaveGroup = namedPeople.length >= 2 && !groups.some((g) => groupKey(g.people) === groupKey(namedPeople));
  const saveGroup = () => {
    if (!canSaveGroup) return;
    const label = namedPeople.length > 3 ? `${namedPeople.slice(0, 3).join(', ')}…` : namedPeople.join(', ');
    saveGroups([{ id: uid(), name: label, people: namedPeople }, ...groups].slice(0, 8));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  const loadGroup = (g: Group) => {
    Haptics.selectionAsync().catch(() => {});
    act((b) => {
      const people = g.people.map((name) => ({ id: uid(), name }));
      return { ...b, people, payer: people[0].id, guests: [], paid: [], items: b.items.map((it) => ({ ...it, who: [] })) };
    });
    setNote('');
  };
  const removeGroup = (g: Group) => confirm('¿Quitar este grupo?', g.name, 'Quitar', () => saveGroups(groups.filter((x) => x.id !== g.id)));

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
  const tk = bill.mode === 'items' ? cents(bill.ticketTotal) : 0;
  const tipNum = num(bill.tip);
  const showTipInput = tipOther || !TIPS.includes(tipNum);

  /* ----- Pantallas ----- */

  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  const lightTop = screen === 'paste' || screen === 'review' || screen === 'pay';
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style={lightTop && !dark ? 'dark' : 'light'} />

      {screen === 'start' && (
        <FadeIn key="start" style={{ flex: 1 }} from={0}>
          <StartScreen
            insets={insets}
            ocr={isOcrAvailable}
            busy={scanBusy}
            error={scanErr}
            canBack={fromBill}
            onBack={() => {
              setFromBill(false);
              setScanErr('');
              go('bill');
            }}
            canUndo={canUndo}
            onUndo={() => {
              undo();
              go('bill');
            }}
            onPhoto={() => doScan('camera')}
            onLibrary={() => doScan('library')}
            onPaste={() => {
              setPasteErr('');
              go('paste');
            }}
            onManual={() => {
              act((b) => ({ ...b, mode: 'items', items: b.items.length ? b.items : [{ id: uid(), name: '', price: '', who: [] }] }));
              setAssignBy('item');
              go('bill');
            }}
            onEqual={() => {
              act((b) => ({ ...b, mode: 'equal' }));
              go('bill');
            }}
            onSample={() => {
              setBill(sampleBill());
              go('bill');
            }}
          />
        </FadeIn>
      )}

      {screen === 'paste' && (
        <FadeIn key="paste" style={{ flex: 1 }} from={0}>
          <PasteScreen
            insets={insets}
            text={ticketText}
            setText={(t) => {
              setTicketText(t);
              setPasteErr('');
            }}
            error={pasteErr}
            onRead={readPasted}
            onBack={() => go('start')}
          />
        </FadeIn>
      )}

      {screen === 'review' && pending && (
        <FadeIn key="review" style={{ flex: 1 }} from={0}>
          <ReviewScreen
            insets={insets}
            pending={pending}
            onRemove={(id) => {
              smooth();
              setPending((p) => (p ? { ...p, items: p.items.filter((x) => x.id !== id) } : p));
            }}
            onNext={applyPending}
            onBack={() => go('start')}
          />
        </FadeIn>
      )}

      {screen === 'pay' && (
        <FadeIn key="pay" style={{ flex: 1 }} from={0}>
          <PayScreen insets={insets} bill={bill} result={result} color={color} onTogglePaid={togglePaid} onRequest={requestBizum} onBack={() => go('bill')} />
        </FadeIn>
      )}

      {screen === 'bill' && (
        <FadeIn key="bill" style={{ flex: 1 }} from={0}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: insets.bottom + 260 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            scrollEventThrottle={32}
            onLayout={(e) => seen(e.nativeEvent.layout.height)}
            onScroll={(e) => seen(e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height)}
          >
            {/* Cabecera compacta */}
            <View style={[s.header, { paddingTop: insets.top + 10 }]}>
              <FadeIn style={s.headerRow} from={-10}>
                <TextInput
                  style={s.headerTitle}
                  value={bill.title}
                  placeholder="Nombre del plan"
                  placeholderTextColor="#ffffff99"
                  onFocus={snapshotOnFocus}
                  onChangeText={(t) => edit((b) => ({ ...b, title: t }))}
                  accessibilityLabel="Nombre del plan"
                />
                <IconBtn glyph="↶" label="Deshacer" disabled={!canUndo} onPress={undo} />
                <HeaderBtn label="Nueva" a11y="Empezar una cuenta nueva" onPress={reset} />
              </FadeIn>
              <FadeIn style={[s.headerRow, { marginTop: 4 }]} delay={60}>
                <Text style={s.headerSub}>
                  {bill.people.length} personas · pagó {payerName}
                  {bill.sample ? '\nEs un ejemplo: pulsa «Nueva» para empezar la tuya.' : ''}
                </Text>
                <ThemeSwitch />
              </FadeIn>
            </View>

            <ScrollRevealProvider value={{ bottom: seenBottom, offset: bodyY }}>
              <View style={s.body} onLayout={(e) => setBodyY(e.nativeEvent.layout.y)}>
                {/* Cómo repartir */}
                <Section title="¿Cómo repartimos?">
                  <Seg
                    options={[
                      { key: 'items', label: 'Por consumo' },
                      { key: 'equal', label: 'A partes iguales' },
                    ]}
                    value={bill.mode}
                    onChange={(m) =>
                      bill.mode !== m &&
                      act((b) => {
                        if (m === 'equal' && !b.total) {
                          const c = b.items.reduce((a, it) => a + sc(it.price), 0);
                          if (c > 0) return { ...b, mode: m, total: toField(c / 100) };
                        }
                        return { ...b, mode: m };
                      })
                    }
                  />
                  <Text style={[s.hint, { marginTop: 10 }]}>
                    {bill.mode === 'items' ? 'Cada plato lo pagan quienes lo tomaron.' : 'El total se divide entre todos por igual. No hacen falta nombres.'}
                  </Text>
                </Section>

                {/* Partes iguales: total + cuántos sois */}
                {bill.mode === 'equal' && (
                  <Section title="La cuenta" delay={40}>
                    <Text style={s.label}>Total de la cuenta</Text>
                    <View style={s.priceWrap}>
                      <TextInput
                        style={[s.price, s.big]}
                        value={bill.total}
                        placeholder="0,00"
                        placeholderTextColor={C.mute}
                        keyboardType="decimal-pad"
                        onFocus={snapshotOnFocus}
                        onChangeText={(t) => edit((b) => ({ ...b, total: t }))}
                        accessibilityLabel="Total de la cuenta en euros"
                      />
                      <Text style={[s.euro, { fontSize: 24 }]}>€</Text>
                    </View>
                    <View style={s.stepRow}>
                      <Text style={[s.h2, { flex: 1 }]}>¿Cuántos sois?</Text>
                      <Tap
                        style={[s.stepBtn, { backgroundColor: C.soft }, bill.people.length <= 2 && { opacity: 0.4 }]}
                        disabled={bill.people.length <= 2}
                        onPress={() => setCount(bill.people.length - 1)}
                        scaleTo={0.85}
                        accessibilityRole="button"
                        accessibilityLabel="Una persona menos"
                      >
                        <Text style={[s.stepBtnTxt, { color: C.softTxt }]}>−</Text>
                      </Tap>
                      <Text style={s.stepNum} accessibilityLiveRegion="polite">
                        {bill.people.length}
                      </Text>
                      <Tap
                        style={[s.stepBtn, { backgroundColor: C.solid }]}
                        onPress={() => setCount(bill.people.length + 1)}
                        scaleTo={0.85}
                        accessibilityRole="button"
                        accessibilityLabel="Una persona más"
                      >
                        <Text style={[s.stepBtnTxt, { color: C.onSolid }]}>+</Text>
                      </Tap>
                    </View>
                  </Section>
                )}

                {/* Personas */}
                <Section
                  title={bill.mode === 'equal' ? '¿Quién pagó?' : '¿Quiénes sois?'}
                  subtitle={bill.mode === 'equal' ? 'Los nombres son opcionales' : 'Toca «Pagó» en quien pagó la cuenta'}
                  delay={80}
                >
                  {bill.people.map((p, i) => {
                    const isPayer = p.id === bill.payer;
                    return (
                      <FadeIn key={p.id} style={[s.personRow, isPayer && s.personRowOn]}>
                        <Avatar name={personName(bill, p.id)} color={color(p.id)} />
                        <TextInput
                          style={s.personInput}
                          value={p.name}
                          placeholder={`Persona ${i + 1}`}
                          placeholderTextColor={C.mute}
                          onFocus={snapshotOnFocus}
                          onChangeText={(t) => edit((b) => ({ ...b, people: b.people.map((x) => (x.id === p.id ? { ...x, name: t } : x)) }))}
                          accessibilityLabel={`Nombre de la persona ${i + 1}`}
                        />
                        <Tap
                          style={[s.payBtn, isPayer && s.payBtnOn]}
                          scaleTo={0.9}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            act((b) => ({ ...b, payer: p.id }));
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={isPayer ? `${personName(bill, p.id)} pagó` : `Marcar que pagó ${personName(bill, p.id)}`}
                          accessibilityState={{ selected: isPayer }}
                        >
                          <Text style={[s.payTxt, isPayer && { color: '#fff' }]}>{isPayer ? '💳 Pagó' : 'Pagó'}</Text>
                        </Tap>
                        <IconX label={`Quitar a ${personName(bill, p.id)}`} disabled={bill.people.length < 2} onPress={() => removePerson(p.id)} />
                      </FadeIn>
                    );
                  })}
                  {bill.mode === 'items' && (
                    <View style={s.addRow}>
                      <TextInput
                        style={[s.input, s.grow]}
                        value={newPerson}
                        placeholder="Añadir persona…"
                        placeholderTextColor={C.mute}
                        onChangeText={setNewPerson}
                        onSubmitEditing={addPerson}
                        returnKeyType="done"
                        submitBehavior="submit"
                      />
                      <Tap style={[s.addBtn, !newPerson.trim() && { opacity: 0.4 }]} onPress={addPerson} accessibilityRole="button" accessibilityLabel="Añadir persona">
                        <Text style={s.addBtnTxt}>＋</Text>
                      </Tap>
                    </View>
                  )}
                  {bill.mode === 'items' && (groups.length > 0 || canSaveGroup) && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={s.label}>Tus grupos</Text>
                      <View style={s.chips}>
                        {groups.map((g) => (
                          <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Chip label={g.name} on={false} onPress={() => loadGroup(g)} />
                            <IconX label={`Quitar el grupo ${g.name}`} onPress={() => removeGroup(g)} />
                          </View>
                        ))}
                        {canSaveGroup && <Chip label="＋ Guardar este grupo" on={false} onPress={saveGroup} />}
                      </View>
                    </View>
                  )}
                </Section>

                {/* Platos */}
                {bill.mode === 'items' && (
                  <Section
                    title="Platos"
                    delay={120}
                    right={
                      <Tap
                        style={s.payBtn}
                        scaleTo={0.92}
                        onPress={() => {
                          setFromBill(true);
                          setScanErr('');
                          go('start');
                        }}
                        accessibilityRole="button"
                      >
                        <Text style={[s.payTxt, { color: C.softTxt }]}>Leer ticket</Text>
                      </Tap>
                    }
                  >
                    {bill.items.length > 0 && (
                      <View style={{ marginBottom: 12 }}>
                        <Seg
                          options={[
                            { key: 'item', label: 'Por plato' },
                            { key: 'person', label: 'Por persona' },
                          ]}
                          value={assignBy}
                          onChange={(k) => {
                            smooth();
                            setNote('');
                            setAssignBy(k);
                          }}
                        />
                      </View>
                    )}

                    {assignBy === 'person' && bill.items.length > 0 ? (
                      <FadeIn key="person" from={8}>
                        <PersonAssign
                          bill={bill}
                          result={result}
                          sel={sel}
                          onSel={(id) => {
                            setNote('');
                            setSel(id);
                          }}
                          onToggle={togglePersonItem}
                          color={color}
                          note={note}
                        />
                      </FadeIn>
                    ) : (
                      <FadeIn key="item" from={8}>
                        {bill.items.map((it, i) => {
                          const c = sc(it.price);
                          const n = consumers(bill, it).length;
                          const allSel = it.who.filter((w) => bill.people.some((p) => p.id === w)).length === 0;
                          return (
                            <FadeIn key={it.id} style={s.item}>
                              <View style={s.itemTop}>
                                <TextInput
                                  style={s.itemName}
                                  value={it.name}
                                  placeholder="Plato o bebida"
                                  placeholderTextColor={C.mute}
                                  onFocus={snapshotOnFocus}
                                  onChangeText={(t) => edit((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, name: t } : x)) }))}
                                  accessibilityLabel={`Plato ${i + 1}`}
                                />
                                <View style={s.priceWrap}>
                                  <TextInput
                                    style={s.price}
                                    value={it.price}
                                    placeholder="0,00"
                                    placeholderTextColor={C.mute}
                                    keyboardType="numbers-and-punctuation"
                                    onFocus={snapshotOnFocus}
                                    onChangeText={(t) => edit((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, price: t } : x)) }))}
                                    accessibilityLabel={`Precio de ${it.name || `plato ${i + 1}`}`}
                                  />
                                  <Text style={s.euro}>€</Text>
                                </View>
                                <IconX label="Borrar plato" onPress={() => act((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) }))} />
                              </View>
                              <View style={s.chips}>
                                <Chip label="Todos" on={allSel} onPress={() => act((b) => ({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, who: [] } : x)) }))} />
                                {bill.people.map((p) => (
                                  <Chip
                                    key={p.id}
                                    label={personName(bill, p.id)}
                                    color={color(p.id)}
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
                              <Text style={s.each}>{c ? `${n === 1 ? '1 persona' : `${n} personas`} · ${eur(Math.round(c / n))} cada una` : 'Pon el precio'}</Text>
                            </FadeIn>
                          );
                        })}
                        <Tap
                          style={s.addItem}
                          scaleTo={0.98}
                          onPress={() => act((b) => ({ ...b, items: [...b.items, { id: uid(), name: '', price: '', who: [] }] }))}
                          accessibilityRole="button"
                        >
                          <Text style={s.addItemTxt}>＋ Añadir plato o bebida</Text>
                        </Tap>
                      </FadeIn>
                    )}

                    {tk > 0 && result.sub > 0 && tk === result.sub && <Banner kind="ok">✓ Cuadra con el total del ticket</Banner>}
                    {tk > 0 && result.sub > 0 && tk !== result.sub && (
                      <Banner kind="warn">
                        La suma de los platos ({eur(result.sub)}) no cuadra con el total del ticket ({eur(tk)}). Revisa los precios.
                      </Banner>
                    )}
                  </Section>
                )}

                {/* Propina en una fila */}
                <Section title="Propina" subtitle={result.tipC ? `${eur(result.tipC)}, según lo que tomó cada uno` : undefined} delay={160}>
                  <View style={s.tipRow}>
                    {TIPS.map((v) => (
                      <Chip
                        key={v}
                        label={v === 0 ? 'Sin' : `${v} %`}
                        on={!showTipInput && tipNum === v}
                        onPress={() => {
                          setTipOther(false);
                          act((b) => ({ ...b, tip: String(v) }));
                        }}
                      />
                    ))}
                    <Chip
                      label="Otra"
                      on={showTipInput}
                      onPress={() => {
                        smooth();
                        setTipOther(true);
                      }}
                    />
                  </View>
                  {showTipInput && (
                    <FadeIn style={[s.row, { alignItems: 'center', marginTop: 10 }]} from={6}>
                      <View style={[s.priceWrap, { width: 110 }]}>
                        <TextInput
                          style={s.price}
                          value={bill.tip}
                          keyboardType="decimal-pad"
                          onFocus={snapshotOnFocus}
                          onChangeText={(t) => edit((b) => ({ ...b, tip: t }))}
                          accessibilityLabel="Propina en porcentaje"
                        />
                        <Text style={s.euro}>%</Text>
                      </View>
                    </FadeIn>
                  )}
                </Section>

                {/* Invitar */}
                {bill.people.length > 2 && (
                  <Section title="¿Invitáis a alguien?" subtitle="Su parte la reparte el resto, sin dar explicaciones" delay={200}>
                    <View style={s.chips}>
                      {bill.people.map((p) => (
                        <Chip key={p.id} label={`${bill.guests.includes(p.id) ? '🎉 ' : ''}${personName(bill, p.id)}`} color={color(p.id)} on={bill.guests.includes(p.id)} onPress={() => toggleGuest(p.id)} />
                      ))}
                    </View>
                    {note ? <Banner kind="warn">{note}</Banner> : null}
                  </Section>
                )}

                {/* Redondeo */}
                <Section title="Redondeo" subtitle="Para pedir Bizums sin céntimos; quien pagó compensa la diferencia" delay={240}>
                  <View style={s.tipRow}>
                    {ROUNDS.map((o) => (
                      <Chip key={o.v} label={o.label} on={bill.round === o.v} onPress={() => act((b) => ({ ...b, round: o.v }))} />
                    ))}
                  </View>
                </Section>
              </View>
            </ScrollRevealProvider>
          </ScrollView>

          {/* Lo que pone cada uno, siempre a la vista */}
          <FadeIn style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} delay={250} from={40}>
            <Sheet
              bill={bill}
              result={result}
              color={color}
              open={sheetOpen}
              onToggle={() => {
                smooth();
                setSheetOpen((v) => !v);
              }}
              onShare={shareSummary}
              onCopy={copySummary}
              onPay={() => go('pay')}
              copied={copied}
              bottomInset={insets.bottom}
              maxHeight={Math.round(winH * 0.78)}
            />
          </FadeIn>
        </FadeIn>
      )}
    </KeyboardAvoidingView>
  );
}
