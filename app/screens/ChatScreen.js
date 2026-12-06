import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import api from '../utils/api';
import { timeLabel } from '../utils/slots';
import { t } from '../utils/i18n';

// Colours and quick replies differ between the two apps; the rest is the same file.
const THEME = {
  header: '#fff', headerText: '#1a1a2e', back: '#6353f7',
  mine: '#6353f7', mineText: '#fff', theirs: '#fff', theirsText: '#1a1a2e',
};
const QUICK = ['Gate par aa jayein', 'Kitni dair lagegi?', 'Theek hai, shukriya'];

const POLL_MS = 4000;
let tempId = 0;

export default function ChatScreen({ navigation, route }) {
  const id = route.params?.id;
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState([]); // sent by me, not confirmed yet: { tmp, body, failed }
  const [text, setText] = useState('');
  const [canSend, setCanSend] = useState(true);
  const [other, setOther] = useState(route.params?.name || '');
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const scroll = useRef(null);
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/bookings/${id}/messages`);
      setMessages(res.data.messages);
      setCanSend(res.data.can_send);
      if (res.data.other_name) setOther(res.data.other_name);
      setOffline(false);
    } catch (e) {
      if (e.response?.status === 404) { setCanSend(false); setMessages([]); }
      else setOffline(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Poll while the screen is open.
  useEffect(() => {
    const start = () => { load(); clearInterval(timer.current); timer.current = setInterval(load, POLL_MS); };
    const stop = () => clearInterval(timer.current);
    const f = navigation.addListener('focus', start);
    const b = navigation.addListener('blur', stop);
    return () => { f(); b(); stop(); };
  }, [navigation, load]);

  const send = async (bodyArg, retryTmp) => {
    const body = (bodyArg ?? text).trim();
    if (!body) return;
    const tmp = retryTmp ?? ++tempId;
    if (retryTmp) setPending((p) => p.map((m) => (m.tmp === tmp ? { ...m, failed: false } : m)));
    else { setPending((p) => [...p, { tmp, body, failed: false }]); setText(''); }
    try {
      const res = await api.post(`/bookings/${id}/messages`, { body });
      setPending((p) => p.filter((m) => m.tmp !== tmp));
      setMessages((list) => (list.some((m) => m.id === res.data.message.id) ? list : [...list, res.data.message]));
    } catch (e) {
      const msg = e.response?.data?.message;
      setPending((p) => p.map((m) => (m.tmp === tmp ? { ...m, failed: true, error: msg } : m)));
      if (e.response?.status === 400 && /khatam/.test(msg || '')) setCanSend(false);
    }
  };

  const all = [...messages, ...pending.map((p) => ({ ...p, mine: true, pending: true }))];

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{other || t('Chat')}</Text>
          <Text style={styles.sub}>{t('Booking #')}{id}</Text>
        </View>
      </View>

      {offline ? <Text style={styles.offline}>{t('Internet ka masla — dobara koshish ho rahi hai…')}</Text> : null}

      <ScrollView
        ref={scroll}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => scroll.current && scroll.current.scrollToEnd({ animated: false })}
      >
        {loading ? <ActivityIndicator color={THEME.mine} style={{ marginTop: 40 }} /> : null}
        {!loading && all.length === 0 ? (
          <Text style={styles.empty}>
            {t('Abhi koi message nahi.')}{'\n'}{t('Yahan aap job ke baare mein baat kar sakte hain.')}
          </Text>
        ) : null}
        {all.map((m) => (
          <View key={m.id ? `m${m.id}` : `t${m.tmp}`} style={[styles.row, m.mine ? styles.rowMine : styles.rowTheirs]}>
            <View style={[styles.bubble, m.mine ? styles.mine : styles.theirs, m.failed && styles.failed]}>
              <Text style={[styles.body, { color: m.mine ? THEME.mineText : THEME.theirsText }]}>{m.body}</Text>
              <Text style={[styles.meta, { color: m.mine ? 'rgba(255,255,255,0.75)' : '#999' }]}>
                {m.pending ? (m.failed ? t('Nahi gaya') : t('Bhej rahe hain…')) : `${timeLabel(m.at)}${m.mine ? (m.read ? '  ✓✓' : '  ✓') : ''}`}
              </Text>
            </View>
            {m.failed ? (
              <TouchableOpacity onPress={() => send(m.body, m.tmp)}>
                <Text style={styles.retry}>{m.error && !/khatam/.test(m.error) ? m.error : t('Dobara bhejein ↻')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
      </ScrollView>

      {canSend ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow} keyboardShouldPersistTaps="handled">
            {QUICK.map((q) => (
              <TouchableOpacity key={q} style={styles.quick} onPress={() => send(t(q))}>
                <Text style={styles.quickText}>{t(q)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={t('Message likhein…')}
              placeholderTextColor="#999"
              multiline
              maxLength={1000}
            />
            <TouchableOpacity style={[styles.sendBtn, !text.trim() && { opacity: 0.4 }]} onPress={() => send()} disabled={!text.trim()}>
              <Text style={styles.sendText}>{t('Bhejein')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Text style={styles.closed}>{t('Yeh job khatam ho chuki hai — chat sirf parhne ke liye hai.')}</Text>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f0f7' },
  header: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 14, backgroundColor: THEME.header, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, borderBottomColor: '#eee' },
  backText: { color: THEME.back, fontSize: 16 },
  title: { fontSize: 18, fontWeight: 'bold', color: THEME.headerText },
  sub: { fontSize: 12, color: '#999' },
  offline: { backgroundColor: '#fff7ed', color: '#9a3412', fontSize: 12, textAlign: 'center', padding: 6 },
  list: { flex: 1 },
  listContent: { padding: 12, paddingBottom: 20 },
  empty: { textAlign: 'center', color: '#888', marginTop: 40, lineHeight: 22 },
  row: { marginVertical: 3, maxWidth: '82%' },
  rowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  mine: { backgroundColor: THEME.mine, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: THEME.theirs, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#ebe9f5' },
  failed: { opacity: 0.6 },
  body: { fontSize: 15, lineHeight: 20 },
  meta: { fontSize: 10, marginTop: 3, textAlign: 'right' },
  retry: { color: '#ef4444', fontSize: 12, marginTop: 2 },
  quickRow: { paddingHorizontal: 10, paddingVertical: 6, gap: 8 },
  quick: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d9d5fb', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  quickText: { color: '#6353f7', fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', padding: 10, gap: 8, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#eee' },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: '#f6f6fa', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: '#1a1a2e' },
  sendBtn: { backgroundColor: '#6353f7', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 11 },
  sendText: { color: '#fff', fontWeight: '700' },
  closed: { textAlign: 'center', color: '#888', padding: 14, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#eee' },
});
