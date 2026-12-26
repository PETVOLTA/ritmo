import { NativeTabs } from 'expo-router/native-tabs';

import { FONT_SEMI } from '@/lib/fonts';
import { C } from '@/lib/theme';

// 5 abas é o limite do iPhone sem aparecer "Mais"; Progresso e Perfil abrem pelo topo do Início
// cada aba já soma a margem do topo; o ajuste automático do sistema somaria de novo e deixaria um vão
export default function TabsLayout() {
  return (
    <NativeTabs tintColor={C.neon} backgroundColor={C.bg} labelStyle={{ fontFamily: FONT_SEMI }}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>Início</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="record" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'record.circle', selected: 'record.circle.fill' }} />
        <NativeTabs.Trigger.Label>Gravar</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="nutricao" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf="fork.knife" />
        <NativeTabs.Trigger.Label>Nutrição</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="academia" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'dumbbell', selected: 'dumbbell.fill' }} />
        <NativeTabs.Trigger.Label>Academia</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="matilha" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.3', selected: 'person.3.fill' }} />
        <NativeTabs.Trigger.Label>Matilha</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
