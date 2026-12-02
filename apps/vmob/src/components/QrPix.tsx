import { tokens } from '@vmob/tema';
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** Margem branca em volta do QR, em módulos (a norma pede 4). */
const MARGEM = 4;

/**
 * QR do Pix gerado no próprio app a partir do código copia-e-cola (contrato do Pay, 5.1).
 * Marinho da marca sobre branco: contraste alto para qualquer leitor de banco.
 */
export function QrPix({ codigo, tamanho = 232 }: { codigo: string; tamanho?: number }) {
  const { caminho, lado } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(codigo);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let l = 0; l < n; l++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(l, c)) d += `M${c + MARGEM} ${l + MARGEM}h1v1h-1z`;
      }
    }
    return { caminho: d, lado: n + MARGEM * 2 };
  }, [codigo]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR do Pix. Abra o app do seu banco e leia este código, ou use o botão para copiar."
      style={{ alignSelf: 'center', borderRadius: tokens.radius.item, overflow: 'hidden' }}
    >
      <Svg width={tamanho} height={tamanho} viewBox={`0 0 ${lado} ${lado}`}>
        <Rect x={0} y={0} width={lado} height={lado} fill={tokens.color.brandWhite} />
        <Path d={caminho} fill={tokens.color.bg} />
      </Svg>
    </View>
  );
}
