import QRCode from 'qrcode';

/**
 * QR code of a calibration certificate as an SVG data URL.
 *
 * The code contains the document number, the session identifier, the revision of the
 * record and the first characters of its digest. It does not contain a web address:
 * the application has no online verification service.
 */
export async function qrSvgDataUrl(payload: string): Promise<string | null> {
  try {
    const svg = await QRCode.toString(payload, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0e1424', light: '#ffffff' },
    });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return null;
  }
}
