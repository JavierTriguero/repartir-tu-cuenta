/** Pantallas de inicio / ticket, asignación por persona y hoja inferior con el reparto. */
import { ActivityIndicator, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { type Bill, consumers, eur, personName, type Result, sc } from './split';
import { Bar, CountUp, FadeIn, Tap } from './anim';
import { Avatar, Banner, Btn, HeaderBtn, IconX, ThemeSwitch, useT } from './ui';

/* ---------- Tipos compartidos ---------- */

export type PendingItem = { id: string; name: string; cents: number };
export type Pending = { items: PendingItem[]; total: number; merchant?: string; uri?: string };
export type Insets = { top: number; bottom: number };

/* ---------- 0. ¿Cómo empezamos? ---------- */

export function StartScreen(p: {
  insets: Insets;
  ocr: boolean;
  busy: boolean;
  error?: string;
  canBack: boolean;
  onBack: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onPhoto: () => void;
  onLibrary: () => void;
  onPaste: () => void;
  onManual: () => void;
  onEqual: () => void;
  onSample: () => void;
}) {
  const { s, C } = useT();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: p.insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
      <View style={[s.startHero, { paddingTop: p.insets.top + 14 }]}>
        <FadeIn style={[s.headerRow, { marginBottom: 14 }]} from={-10}>
          <Text style={[s.startKicker, { flex: 1 }]}>{p.canBack ? 'Importar ticket' : 'Cuenta nueva'}</Text>
          <ThemeSwitch />
          {p.canBack && <HeaderBtn label="Cancelar" onPress={p.onBack} />}
        </FadeIn>
        <FadeIn delay={60}>
          <Text style={s.startTitle} accessibilityRole="header">
            {p.canBack ? 'Leer otro ticket' : '¿Cómo empezamos?'}
          </Text>
          <Text style={s.startLead}>
            {p.ocr ? 'Con el ticket apunto los platos y precios por ti.' : 'Pega el texto del ticket y apunto los platos y precios por ti.'}
          </Text>
        </FadeIn>
      </View>

      <View style={[s.body, { gap: 10 }]}>
        {p.ocr && (
          <FadeIn delay={120}>
            <Tap style={[s.mainAction, p.busy && { opacity: 0.6 }]} disabled={p.busy} onPress={p.onPhoto} scaleTo={0.97} accessibilityRole="button">
              <View style={s.mainActionIcon}>
                <Text style={{ fontSize: 24 }}>📷</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.mainActionTitle}>Hacer foto al ticket</Text>
                <Text style={s.mainActionSub}>Se lee en tu iPhone, sin enviar nada a internet</Text>
              </View>
            </Tap>
          </FadeIn>
        )}
        <FadeIn delay={170} style={{ flexDirection: 'row', gap: 10 }}>
          {p.ocr && (
            <Tap style={[s.tile, p.busy && { opacity: 0.6 }]} disabled={p.busy} onPress={p.onLibrary} scaleTo={0.95} accessibilityRole="button">
              <Text style={s.tileGlyph}>🖼️</Text>
              <Text style={s.tileTxt}>Foto de la galería</Text>
            </Tap>
          )}
          <Tap style={[s.tile, !p.ocr && { backgroundColor: C.cta }]} onPress={p.onPaste} scaleTo={0.95} accessibilityRole="button">
            <Text style={s.tileGlyph}>📋</Text>
            <Text style={[s.tileTxt, !p.ocr && { color: '#fff' }]}>Pegar el texto del ticket</Text>
          </Tap>
        </FadeIn>

        {p.busy && (
          <FadeIn style={[s.row, { alignItems: 'center', padding: 12 }]}>
            <ActivityIndicator color={C.coral} />
            <Text style={s.hint}>Leyendo el ticket…</Text>
          </FadeIn>
        )}
        {p.error ? (
          <FadeIn>
            <Banner kind="err">{p.error}</Banner>
          </FadeIn>
        ) : null}

        {!p.canBack && (
          <FadeIn delay={220} style={{ gap: 10 }}>
            <Text style={s.groupLabel}>Sin ticket</Text>
            <ListBtn label="Apuntar los platos a mano" onPress={p.onManual} />
            <ListBtn label="Dividir a partes iguales" onPress={p.onEqual} />
            <Text style={s.groupLabel}>¿Es tu primera vez?</Text>
            <ListBtn label="Ver un ejemplo" onPress={p.onSample} />
            {p.canUndo && <ListBtn label="Recuperar la cuenta anterior" onPress={p.onUndo} />}
          </FadeIn>
        )}
      </View>
    </ScrollView>
  );
}

function ListBtn({ label, onPress }: { label: string; onPress: () => void }) {
  const { s } = useT();
  return (
    <Tap style={s.listBtn} onPress={onPress} scaleTo={0.98} accessibilityRole="button">
      <Text style={s.listBtnTxt}>{label}</Text>
      <Text style={s.chev}>›</Text>
    </Tap>
  );
}

function TopBar({ title, onBack, insets }: { title: string; onBack: () => void; insets: Insets }) {
  const { s } = useT();
  return (
    <View style={[s.topRow, { paddingTop: insets.top + 12 }]}>
      <Tap style={s.backBtn} onPress={onBack} scaleTo={0.85} accessibilityRole="button" accessibilityLabel="Volver">
        <Text style={s.backTxt}>‹</Text>
      </Tap>
      <Text style={[s.h1, { fontSize: 22 }]} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

/* ---------- Pegar el texto del ticket ---------- */

export function PasteScreen(p: { insets: Insets; text: string; setText: (t: string) => void; error?: string; onRead: () => void; onBack: () => void }) {
  const { s, C } = useT();
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: p.insets.bottom + 100 }} keyboardShouldPersistTaps="handled">
        <TopBar title="Pegar el texto" onBack={p.onBack} insets={p.insets} />
        <FadeIn style={[s.body, { gap: 12 }]}>
          <View style={s.steps}>
            <Text style={s.stepTxt}>1. Abre la foto del ticket en Fotos.</Text>
            <Text style={s.stepTxt}>2. Mantén pulsado el texto y toca «Seleccionar todo».</Text>
            <Text style={s.stepTxt}>3. Toca «Copiar» y pégalo aquí abajo.</Text>
          </View>
          <View>
            <Text style={s.label}>Texto del ticket</Text>
            <TextInput
              style={s.pasteBox}
              value={p.text}
              onChangeText={p.setText}
              multiline
              placeholder="Pega aquí el texto del ticket"
              placeholderTextColor={C.mute}
              textAlignVertical="top"
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel="Texto del ticket"
            />
          </View>
          {p.error ? <Banner kind="err">{p.error}</Banner> : null}
        </FadeIn>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: p.insets.bottom + 16 }]}>
        <Btn label="Leer texto" kind="primary" big onPress={p.onRead} />
      </View>
    </View>
  );
}

/* ---------- Revisar lo leído ---------- */

export function ReviewScreen(p: { insets: Insets; pending: Pending; onRemove: (id: string) => void; onNext: () => void; onBack: () => void }) {
  const { s } = useT();
  const { items, total, merchant, uri } = p.pending;
  const sum = items.reduce((a, x) => a + x.cents, 0);
  const matches = total > 0 && total === sum;
  const msg = !total
    ? `He leído ${items.length} ${items.length === 1 ? 'plato' : 'platos'}. Suman ${eur(sum)}.`
    : matches
      ? `He leído ${items.length} platos y cuadran con el total del ticket (${eur(total)}).`
      : `He leído ${items.length} platos: suman ${eur(sum)} pero el ticket dice ${eur(total)}. Revisa los precios.`;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: p.insets.bottom + 100 }}>
        <TopBar title="Revisa el ticket" onBack={p.onBack} insets={p.insets} />
        <FadeIn style={[s.body, { gap: 12 }]}>
          <View style={[s.row, { alignItems: 'center', flexWrap: 'nowrap' }]}>
            {uri ? <Image source={{ uri }} style={s.thumb} /> : null}
            <View style={{ flex: 1 }}>
              <Banner kind={matches || !total ? 'ok' : 'warn'}>{(matches ? '✓ ' : '') + msg}</Banner>
            </View>
          </View>
          <View style={s.card}>
            <Text style={[s.label, { marginBottom: 4 }]}>{merchant || 'Ticket'}</Text>
            {items.map((it) => (
              <View key={it.id} style={s.reviewRow}>
                <Text style={s.reviewName}>{it.name}</Text>
                <Text style={s.reviewPrice}>{eur(it.cents)}</Text>
                <IconX label={`Quitar ${it.name}`} onPress={() => p.onRemove(it.id)} />
              </View>
            ))}
            <View style={s.sumRow}>
              <Text style={s.sumTxt}>Suma</Text>
              <Text style={s.sumTxt}>{eur(sum)}</Text>
            </View>
          </View>
          <Text style={s.hint}>Podrás corregir nombres y precios en el siguiente paso.</Text>
        </FadeIn>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: p.insets.bottom + 16 }]}>
        <Btn label="Siguiente: ¿quién tomó qué?" kind="dark" big disabled={!items.length} onPress={p.onNext} />
      </View>
    </View>
  );
}

/* ---------- Asignar platos por persona ---------- */

export function PersonAssign(p: {
  bill: Bill;
  result: Result;
  sel: string;
  onSel: (id: string) => void;
  onToggle: (itemId: string) => void;
  color: (id: string) => string;
  note?: string;
}) {
  const { s, C } = useT();
  const { bill, sel } = p;
  const selName = personName(bill, sel);
  const idx = bill.people.findIndex((x) => x.id === sel);
  const next = bill.people[(idx + 1) % bill.people.length];
  const total = (id: string) => p.result.rows.find((r) => r.id === id)?.total ?? 0;
  const items = bill.items.filter((it) => it.name.trim() || sc(it.price));

  return (
    <View>
      <View style={s.pickGrid} accessibilityRole="radiogroup" accessibilityLabel="Persona">
        {bill.people.map((x) => {
          const on = x.id === sel;
          return (
            <Tap
              key={x.id}
              style={[s.pick, on && { backgroundColor: C.soft }]}
              onPress={() => p.onSel(x.id)}
              scaleTo={0.92}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${personName(bill, x.id)}, ${eur(total(x.id))}`}
            >
              <View style={on ? { borderRadius: 30, borderWidth: 3, borderColor: p.color(x.id), padding: 2 } : { padding: 5 }}>
                <Avatar name={personName(bill, x.id)} color={p.color(x.id)} size={44} />
              </View>
              <Text style={[s.pickName, on && { fontWeight: '800' }]} numberOfLines={1}>
                {personName(bill, x.id)}
              </Text>
              <Text style={s.pickTotal}>{eur(total(x.id))}</Text>
            </Tap>
          );
        })}
      </View>

      <Text style={[s.hint, { marginBottom: 6 }]}>
        Toca lo que tomó <Text style={{ fontWeight: '800', color: C.ink }}>{selName}</Text>
      </Text>
      {items.map((it) => {
        const who = consumers(bill, it);
        const mine = who.includes(sel);
        const n = who.length;
        const c = sc(it.price);
        const shared =
          n === bill.people.length ? 'Lo compartís todos' : n === 1 ? `Solo ${personName(bill, who[0])}` : `Entre ${who.map((w) => personName(bill, w)).join(', ')}`;
        return (
          <Tap
            key={it.id}
            style={s.checkRow}
            scaleTo={0.98}
            onPress={() => p.onToggle(it.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: mine }}
            accessibilityLabel={`${it.name || 'Sin nombre'}, ${shared}`}
          >
            <View style={[s.checkBox, { borderColor: mine ? p.color(sel) : C.dash, backgroundColor: mine ? p.color(sel) : 'transparent' }]}>
              {mine && <Text style={s.checkMark}>✓</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.checkName}>{it.name || 'Sin nombre'}</Text>
              <Text style={s.checkSub}>{shared}</Text>
            </View>
            <Text style={[s.checkAmt, { color: mine ? C.ink : C.mute }]}>{eur(mine ? Math.round(c / n) : c)}</Text>
          </Tap>
        );
      })}
      {p.note ? <Banner kind="warn">{p.note}</Banner> : null}
      {bill.people.length > 1 && (
        <View style={{ marginTop: 12 }}>
          <Btn label={`Siguiente: ${personName(bill, next.id)}`} kind="soft" onPress={() => p.onSel(next.id)} />
        </View>
      )}
    </View>
  );
}

/* ---------- Hoja inferior: lo que pone cada uno ---------- */

export function Sheet(p: {
  bill: Bill;
  result: Result;
  color: (id: string) => string;
  open: boolean;
  onToggle: () => void;
  onShare: () => void;
  onCopy: () => void;
  onPay: () => void;
  copied: boolean;
  bottomInset: number;
  maxHeight: number;
}) {
  const { s, C } = useT();
  const { bill, result } = p;
  const payer = personName(bill, bill.payer);
  const owed = result.rows.filter((r) => r.id !== bill.payer).reduce((a, r) => a + r.total, 0);
  const debtors = result.rows.filter((r) => r.id !== bill.payer);
  const maxTotal = Math.max(1, ...result.rows.map((r) => r.total));
  const detail = (id: string, tip: number) => {
    const me = id === bill.payer;
    const row = result.rows.find((x) => x.id === id);
    if (row && row.gift < 0) return 'Invitado 🎉';
    let txt: string;
    if (bill.mode === 'equal') txt = 'Parte igual de la cuenta';
    else {
      const names = bill.items.filter((it) => sc(it.price) && consumers(bill, it).includes(id)).map((it) => it.name || 'Sin nombre');
      txt = names.length ? names.join(', ') : 'No ha tomado nada';
    }
    if (tip) txt += ` · ${eur(tip)} de propina`;
    if (row && row.gift > 0) txt += ` · ${eur(row.gift)} de invitación`;
    if (row && row.adj && !me) txt += ` · redondeo ${row.adj > 0 ? '+' : '-'}${eur(Math.abs(row.adj))}`;
    if (me) txt = `Pagó ${eur(result.total)} · recupera ${eur(owed)}\n` + txt;
    return txt;
  };

  return (
    <View style={[s.sheet, { paddingBottom: p.bottomInset + 14, maxHeight: p.maxHeight }]}>
      <Tap style={s.handleHit} onPress={p.onToggle} scaleTo={1} accessibilityRole="button" accessibilityLabel={p.open ? 'Ocultar el detalle' : 'Ver el detalle'}>
        <View style={s.handle} />
      </Tap>
      <View style={s.sheetHead}>
        <Text style={s.sheetLead} numberOfLines={1}>
          {debtors.length ? (
            <>
              Le debéis a <Text style={{ color: C.ink, fontWeight: '700' }}>{payer}</Text>
            </>
          ) : (
            'Total de la cuenta'
          )}
        </Text>
        <CountUp cents={debtors.length ? owed : result.total} style={s.sheetOwed} pop />
      </View>

      {!result.sub ? (
        <Text style={[s.hint, { marginBottom: 4 }]}>Añade los precios para ver cuánto pone cada uno.</Text>
      ) : p.open ? (
        <FadeIn key="open" from={10}>
          <ScrollView style={{ maxHeight: p.maxHeight - 200 }}>
            {result.rows.map((r) => (
              <View key={r.id} style={s.detailRow}>
                <Avatar name={personName(bill, r.id)} color={p.color(r.id)} />
                <View style={{ flex: 1 }}>
                  <View style={s.detailTop}>
                    <Text style={s.detailName} numberOfLines={1}>
                      {personName(bill, r.id)}
                    </Text>
                    <CountUp cents={r.total} style={[s.detailAmt, r.id === bill.payer && { color: C.coralDark }]} />
                  </View>
                  <Bar pct={(r.total / maxTotal) * 100} color={p.color(r.id)} style={{ height: 5, backgroundColor: C.soft, borderRadius: 3, marginTop: 6, overflow: 'hidden' }} fillStyle={{ height: 5, borderRadius: 3 }} />
                  <Text style={s.detailTxt}>{detail(r.id, r.tip)}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </FadeIn>
      ) : (
        <FadeIn key="closed" from={10}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(debtors.length ? debtors : result.rows).map((r) => (
              <Tap key={r.id} style={s.debtor} onPress={p.onToggle} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`${personName(bill, r.id)} pone ${eur(r.total)}`}>
                <Avatar name={personName(bill, r.id)} color={p.color(r.id)} size={32} />
                <Text style={s.debtorName} numberOfLines={1}>
                  {personName(bill, r.id)}
                </Text>
                <CountUp cents={r.total} style={s.debtorAmt} />
              </Tap>
            ))}
          </ScrollView>
        </FadeIn>
      )}

      <View style={s.sheetBtns}>
        {p.open ? (
          <Btn label={p.copied ? '✓ Copiado' : 'Copiar'} kind="soft" onPress={p.onCopy} />
        ) : (
          <Btn label="Ver detalle" kind="soft" disabled={!result.sub} onPress={p.onToggle} />
        )}
        <Btn label="Cobrar" kind="soft" disabled={!result.sub} onPress={p.onPay} />
        <Btn label="Enviar al grupo" kind="primary" grow disabled={!result.sub} onPress={p.onShare} />
      </View>
    </View>
  );
}


/* ---------- Cobrar: totales grandes por persona, para enseñar al camarero ---------- */

export function PayScreen(p: {
  insets: Insets;
  bill: Bill;
  result: Result;
  color: (id: string) => string;
  onTogglePaid: (id: string) => void;
  onRequest: (id: string) => void;
  onBack: () => void;
}) {
  const { s, C } = useT();
  const { bill, result } = p;
  const rows = result.rows.filter((r) => r.total > 0);
  const pending = rows.filter((r) => !bill.paid.includes(r.id));
  const left = pending.reduce((a, r) => a + r.total, 0);
  const guests = result.rows.filter((r) => r.total === 0 && bill.guests.includes(r.id));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: p.insets.bottom + 100 }}>
        <TopBar title="Cobrar" onBack={p.onBack} insets={p.insets} />
        <FadeIn style={[s.body, { gap: 12 }]}>
          <Text style={s.hint}>
            Enséñale esta pantalla al camarero para pagar uno a uno. Toca a cada persona cuando haya pagado. Si pagó uno solo, usa «Pedir Bizum».
          </Text>
          {rows.map((r) => {
            const done = bill.paid.includes(r.id);
            const name = personName(bill, r.id);
            const isPayer = r.id === bill.payer;
            return (
              <View key={r.id} style={[s.payRowBig, done && s.payRowDone]}>
                <Tap
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 }}
                  scaleTo={0.98}
                  onPress={() => p.onTogglePaid(r.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${eur(r.total)}. ${done ? 'Pagado. Toca para desmarcar.' : 'Toca para marcar como pagado.'}`}
                  accessibilityState={{ selected: done }}
                >
                  <Avatar name={name} color={p.color(r.id)} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.payNameBig, done && s.payDoneTxt]} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={s.paySub}>{done ? '✓ Pagado' : isPayer ? 'Puso la tarjeta' : 'Pendiente'}</Text>
                  </View>
                  <Text style={[s.payAmtBig, done && s.payDoneTxt]}>{eur(r.total)}</Text>
                </Tap>
                {!isPayer && !done && (
                  <Tap style={s.payBtn} scaleTo={0.92} onPress={() => p.onRequest(r.id)} accessibilityRole="button" accessibilityLabel={`Pedir Bizum a ${name}`}>
                    <Text style={[s.payTxt, { color: C.softTxt }]}>Pedir Bizum</Text>
                  </Tap>
                )}
              </View>
            );
          })}
          {guests.length > 0 && <Text style={s.hint}>Invitados: {guests.map((g) => personName(bill, g.id)).join(', ')} 🎉</Text>}
          {rows.length > 0 && pending.length === 0 ? (
            <Banner kind="ok">✓ Todo cobrado</Banner>
          ) : (
            <Banner kind="warn">{`Falta por pagar: ${eur(left)}`}</Banner>
          )}
        </FadeIn>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: p.insets.bottom + 16 }]}>
        <Btn label="Listo" kind="dark" big onPress={p.onBack} />
      </View>
    </View>
  );
}
