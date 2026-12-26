import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/components/Text';
import { Button, Icon } from '@/components/ui';
import { codigoValido, type Refeicao } from '@/lib/nutricao';
import { porCodigo } from '@/lib/nutricao-db';
import { C, F, R, S } from '@/lib/theme';

export default function Codigo() {
  const p = useLocalSearchParams<{ refeicao?: Refeicao; dia?: string }>();
  const [perm, pedir] = useCameraPermissions();
  const [buscando, setBuscando] = useState(false);
  const [digitado, setDigitado] = useState('');
  const travado = useRef(false);

  const procurar = async (codigo: string) => {
    if (travado.current || !codigoValido(codigo)) return;
    travado.current = true;
    setBuscando(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const params = { refeicao: p.refeicao, dia: p.dia };
    try {
      const a = await porCodigo(codigo);
      if (a) router.replace({ pathname: '/nutricao/alimento', params: { ...params, ref: a.ref, g: String(a.porcao ?? 100) } });
      else router.replace({ pathname: '/nutricao/novo', params: { ...params, codigo } });
    } catch {
      setBuscando(false);
      Alert.alert('Não consegui consultar', 'Confira a internet e tente de novo, ou digite os valores do rótulo.', [
        { text: 'Tentar de novo', onPress: () => (travado.current = false) },
        { text: 'Digitar', onPress: () => router.replace({ pathname: '/nutricao/novo', params: { ...params, codigo } }) },
      ]);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: S.md, gap: S.md }}>
      {perm?.granted ? (
        <View style={{ flex: 1, maxHeight: 420, borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.card }}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
            onBarcodeScanned={buscando ? undefined : (r) => void procurar(r.data)}
          />
          <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {buscando ? <ActivityIndicator size="large" color={C.neon} /> : <View style={{ width: '78%', height: 130, borderRadius: R.md, borderWidth: 3, borderColor: C.neon }} />}
          </View>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: S.md, padding: S.lg, backgroundColor: C.card, borderRadius: R.lg }}>
          <Icon name="barcode.viewfinder" size={48} color={C.neon} />
          <Text style={[F.h2, { color: C.white, textAlign: 'center' }]}>Aponte a câmera para o código de barras</Text>
          <Text style={{ color: C.muted, textAlign: 'center', lineHeight: 20 }}>O app usa a câmera só para ler o código. Nenhuma foto é tirada.</Text>
          {perm && !perm.canAskAgain ? <Button title="Abrir Ajustes" onPress={() => void Linking.openSettings()} /> : <Button title="Continuar" onPress={() => void pedir()} />}
        </View>
      )}
      <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13 }}>Ou digite os números que ficam embaixo das barras:</Text>
      <TextInput
        value={digitado}
        onChangeText={(t) => {
          const so = t.replace(/\D/g, '').slice(0, 13);
          setDigitado(so);
          if (so.length === 13) void procurar(so);
        }}
        keyboardType="number-pad"
        keyboardAppearance="dark"
        placeholder="7891234567895"
        placeholderTextColor={C.gray}
        accessibilityLabel="Número do código de barras"
        style={{ backgroundColor: C.card, color: C.white, borderRadius: R.sm, padding: 14, fontSize: 20, fontWeight: '700', textAlign: 'center' }}
      />
      {digitado.length === 13 && !codigoValido(digitado) ? <Text style={{ color: C.warn, textAlign: 'center' }}>Esse número não confere. Veja se digitou certinho.</Text> : null}
      {digitado.length === 8 || digitado.length === 12 ? <Button title="Procurar" disabled={!codigoValido(digitado) || buscando} onPress={() => void procurar(digitado)} /> : null}
    </View>
  );
}
