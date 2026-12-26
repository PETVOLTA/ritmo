// Metabolismo basal (TMB) e calorias do dia (NDC) — mesmo passo a passo da calculadora da Unimed.
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/Text";
import { Button, Card, Chip, Field, Label, Row } from "@/components/ui";
import { getProfile, saveProfile } from "@/lib/db";
import {
  faixaEmagrecer,
  idadeDe,
  kcal,
  ndc,
  NIVEIS,
  tmb,
  type Nivel,
  type Sexo,
} from "@/lib/metabolismo";
import { C, F, R, S } from "@/lib/theme";

const num = (t: string) => Number(t.replace(",", ".")) || 0;

export default function Metabolismo() {
  const p = getProfile();
  const [sexo, setSexo] = useState<Sexo>(p.sex ?? "M");
  const [peso, setPeso] = useState(
    p.weight ? String(p.weight).replace(".", ",") : "",
  );
  const [altura, setAltura] = useState(p.heightCm ? String(p.heightCm) : "");
  const [idade, setIdade] = useState(
    String(idadeDe(p.birthDate, p.birthYear) ?? ""),
  );
  const [nivel, setNivel] = useState<Nivel>("moderada");
  const [salvo, setSalvo] = useState(false);

  const base = tmb(sexo, num(peso), num(altura), num(idade));
  const diario = ndc(base, nivel);
  const emagrecer = faixaEmagrecer(base, diario);

  const salvar = () => {
    saveProfile({
      sex: sexo,
      weight: num(peso) || p.weight,
      heightCm: num(altura) || p.heightCm,
    });
    setSalvo(true);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ color: C.muted }}>
        Descubra quantas calorias seu corpo gasta parado (metabolismo basal) e
        quanto você precisa comer por dia para manter ou perder peso.
      </Text>

      <View style={{ gap: S.sm }}>
        <Label>1ª etapa · Seus dados</Label>
        <Row style={{ gap: S.sm }}>
          <Chip
            label="Homem"
            active={sexo === "M"}
            onPress={() => {
              setSexo("M");
              setSalvo(false);
            }}
          />
          <Chip
            label="Mulher"
            active={sexo === "F"}
            onPress={() => {
              setSexo("F");
              setSalvo(false);
            }}
          />
        </Row>
        <Card style={{ gap: S.md }}>
          <Field
            label="Peso (kg)"
            keyboardType="decimal-pad"
            value={peso}
            onChangeText={(t) => {
              setPeso(t);
              setSalvo(false);
            }}
          />
          <Field
            label="Altura (cm)"
            keyboardType="number-pad"
            value={altura}
            onChangeText={(t) => {
              setAltura(t);
              setSalvo(false);
            }}
          />
          <Field
            label="Idade"
            keyboardType="number-pad"
            value={idade}
            onChangeText={setIdade}
          />
        </Card>
      </View>

      <Card
        style={{
          alignItems: "center",
          gap: 4,
          borderWidth: 1,
          borderColor: C.neon,
        }}
      >
        <Label color={C.neon}>Metabolismo basal (TMB)</Label>
        <Text style={[F.big, { color: C.white }]}>
          {base ? `${kcal(base)} kcal` : "—"}
        </Text>
        <Text style={{ color: C.muted, textAlign: "center" }}>
          por dia, só para manter coração, respiração e temperatura do corpo
        </Text>
      </Card>

      <View style={{ gap: S.sm }}>
        <Label>2ª etapa · Sua rotina de exercícios</Label>
        {NIVEIS.map((n) => {
          const on = nivel === n.key;
          return (
            <Pressable key={n.key} onPress={() => setNivel(n.key)}>
              <Card
                style={{
                  borderWidth: 1,
                  borderColor: on ? C.neon : C.graphite,
                  backgroundColor: on ? C.neonDim : C.card,
                }}
              >
                <Row
                  style={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: S.sm,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[F.h2, { color: C.white }]}>{n.titulo}</Text>
                    <Text style={{ color: C.muted, fontSize: 13 }}>
                      {n.exemplo}
                    </Text>
                  </View>
                  <Text style={[F.num, { color: on ? C.neon : C.white }]}>
                    {base ? kcal(ndc(base, n.key)) : "—"}
                  </Text>
                </Row>
              </Card>
            </Pressable>
          );
        })}
        <Text style={{ color: C.muted, fontSize: 13 }}>
          Toque na rotina mais parecida com a sua. O número é a sua necessidade
          diária de calorias (NDC).
        </Text>
      </View>

      {base ? (
        <View style={{ gap: S.sm }}>
          <Label>3ª etapa · Para perder peso</Label>
          <Card style={{ gap: 4 }}>
            <Text style={[F.num, { color: C.neon }]}>
              {emagrecer.min === emagrecer.max
                ? `${kcal(emagrecer.min)} kcal/dia`
                : `${kcal(emagrecer.min)} a ${kcal(emagrecer.max)} kcal/dia`}
            </Text>
            <Text style={{ color: C.muted }}>
              Coma de 500 a 600 calorias a menos que a sua NDC. Não fique muito
              tempo comendo menos que o seu metabolismo basal.
              {emagrecer.travouNaTmb
                ? " Aqui a conta já encostou no seu basal, então o limite é ele."
                : ""}
            </Text>
          </Card>
          <Label>4ª etapa · Para manter o novo peso</Label>
          <Card style={{ gap: 4 }}>
            <Text style={[F.num, { color: C.white }]}>
              {kcal(diario)} kcal/dia
            </Text>
            <Text style={{ color: C.muted }}>
              Quando chegar no peso que quer, refaça a conta com o peso novo e
              coma até a sua NDC.
            </Text>
          </Card>
        </View>
      ) : null}

      <Button
        title={
          salvo ? "Salvo no perfil" : "Salvar peso, altura e sexo no perfil"
        }
        icon="checkmark"
        variant="secondary"
        onPress={salvar}
        disabled={salvo}
      />
      <View
        style={{ padding: S.md, borderRadius: R.md, backgroundColor: C.card }}
      >
        <Text style={{ color: C.muted, fontSize: 12 }}>
          Estimativa pela equação de Harris-Benedict, no mesmo formato da
          calculadora &quot;Magros para sempre&quot; (Halpern e Paiva). Não
          substitui a orientação de um nutricionista ou médico.
        </Text>
      </View>
    </ScrollView>
  );
}
