import { GridSevkDurum, GridDurum, SandikDurum } from '../../../core/constants/enums';
import {
  GridSandikKapanisDurumuDto, GridUrunDto, SandikDto, SandikEksikSayilari, sandikEksikSayilari,
  sandikKaliteOnayMetni,
} from '../../../shared/models/index';
import { GRID_DURUM_TANIMLARI, SUREC_BOS_RENK } from './grid-durumlari';

/** Grid ürün ekranının iki görünümü; sorgu parametresi `gorunum` ile seçilir. */
export type GridGorunum = 'liste' | 'sandik';

/** Rotanın sorgu parametrelerinden okunan alanlar (ParamMap'in kullanılan kısmı). */
export interface GridGorunumParametreleri {
  get(ad: string): string | null;
}

/**
 * Açılacak görünüm: geçerli `gorunum` parametresi önceliklidir. Parametre yoksa iş listesi / Grid Sahası
 * bağlantılarının odak satırı (`focusCekiSatiriId`) ya da sandık süzgeci (`sandik`) Liste'yi açar; hiçbiri yoksa
 * seçim paneli gösterilir (null). Seçim hatırlanmaz.
 */
export function gridGorunumuCoz(parametreler: GridGorunumParametreleri): GridGorunum | null {
  const gorunum = parametreler.get('gorunum');
  if (gorunum === 'liste' || gorunum === 'sandik') return gorunum;
  const odak = Number(parametreler.get('focusCekiSatiriId'));
  if (Number.isInteger(odak) && odak > 0) return 'liste';
  return (parametreler.get('sandik') ?? '').trim() ? 'liste' : null;
}

/** Sandık numarasının karşılaştırma anahtarı (boşluksuz, Türkçe küçük harf); listedeki sandık süzgeciyle aynıdır. */
export function sandikNoAnahtari(sandikNo: string | null | undefined): string {
  return (sandikNo ?? '').trim().toLocaleLowerCase('tr-TR');
}

function sandikNumarasi(sandikNo: string): number {
  const eslesme = sandikNo.match(/\d+/);
  return eslesme ? Number(eslesme[0]) : Number.MAX_SAFE_INTEGER;
}

/** Sandık numaralarının doğal sırası: önce ilk sayı (2 < 10), eşitse Türkçe sayısal karşılaştırma. */
export function sandikNoKarsilastir(a: string, b: string): number {
  const fark = sandikNumarasi(a) - sandikNumarasi(b);
  return fark !== 0 ? fark : a.localeCompare(b, 'tr-TR', { numeric: true, sensitivity: 'base' });
}

/** Kartın türü: sandık kaydı olan, kaydı olmayan numara ya da sandık numarası boş satırlar. */
export type GridSandikKartTuru = 'kayitli' | 'kayitsiz' | 'numarasiz';

/** Kartın sol şerit tonu; 3K sandık durumundan gelir. */
export type GridSandikTonu = 'bos' | 'hazirlaniyor' | 'kapali' | 'sevk' | 'saha' | 'kayitsiz';

/** Durum dağılımının bir dilimi: o Grid durumundaki SATIR sayısı (miktar toplanmaz). */
export interface GridDurumDilimi {
  durumId: number;
  etiket: string;
  renk: string;
  sayi: number;
}

/** Sandık görünümündeki bir kart; görünüm hesapları burada, şablon yalnız gösterir. */
export interface GridSandikKarti {
  /** `@for` kimliği: kayıtlı sandıkta sandık kimliği, diğerlerinde sandık numarası. */
  anahtar: string;
  tur: GridSandikKartTuru;
  sandikId: number | null;
  /**
   * Kartın 3K sandık kaydı (proje sandık listesinden; kalite satırı ve kalite penceresi bunu okur). Kayıtsız,
   * numarasız ya da yalnız kapanış yanıtından gelen kartta null.
   */
  sandik: SandikDto | null;
  /** Ekranda görünen numara; numarasız kartta boş. */
  sandikNo: string;
  ad: string | null;
  ton: GridSandikTonu;
  /** 3K durumunun çeviri anahtarı; kayıtsız kartta null. */
  durumAnahtari: string | null;
  kaliteOnayli: boolean;
  /** Kalite rozetinin adı (onaylayan ve tarih, 3K kartındakiyle aynı metin); onaysız sandıkta null. */
  kaliteEtiketi: string | null;
  /** Son kapanma zamanı (sunucu; yalnız kapalı/sevkli sandıkta dolu); kaydı olmayan kartta null. */
  kapanmaTarihi: string | null;
  /** 3K kartındaki eksik uyarısının sayıları (sandık detayındaki satır eksiği); yoksa null. */
  eksik: SandikEksikSayilari | null;
  /** Karttaki Grid satırı sayısı; bölünmüş ürünün her sandık parçası kendi kartında sayılır. */
  satirSayisi: number;
  gridKapananSayisi: number;
  /** Aktif Grid sevk partisinde "Sevk Edildi" olan satır sayısı. */
  sevkteSatirSayisi: number;
  dagilim: GridDurumDilimi[];
  /** "Grid Kapandı 5 · Tam Geldi 2" (çubuğun ipucu). */
  dagilimOzeti: string;
  /** Sunucu "kapatılabilir" dediyse true; karar yoksa ya da kayıtlı sandık değilse false. */
  kapatilabilir: boolean;
  /**
   * Kartta "Kapat" düğmesi adayı: Grid satırı olan açık (boş/hazırlanıyor) kayıtlı sandık. Düğmeye basılınca karar
   * sunucunundur: kapatılamıyorsa neden uyarı olarak gösterilir, kartta yazılmaz.
   */
  kapatmaAdayi: boolean;
  /** Sunucunun bu sandık için kararı; henüz yoksa (yükleniyor, izin yok, kapatma sonrası düşürüldü) null. */
  kapanisKarari: 'uygun' | 'engel' | null;
}

const SANDIK_DURUM_ANAHTARLARI: Readonly<Record<number, string>> = {
  [SandikDurum.Bos]: 'GRID_SANDIK_KAPANIS.DURUM_BOS',
  [SandikDurum.Hazirlaniyor]: 'GRID_SANDIK_KAPANIS.DURUM_HAZIRLANIYOR',
  [SandikDurum.Hazir]: 'GRID_SANDIK_KAPANIS.DURUM_KAPANDI',
  [SandikDurum.Sevkedildi]: 'GRID_SANDIK_KAPANIS.DURUM_SEVK_EDILDI',
};

const SANDIK_TONLARI: Readonly<Record<number, GridSandikTonu>> = {
  [SandikDurum.Bos]: 'bos',
  [SandikDurum.Hazirlaniyor]: 'hazirlaniyor',
  [SandikDurum.Hazir]: 'kapali',
  [SandikDurum.Sevkedildi]: 'sevk',
};

/** Kartın 3K bilgisi: sandık kaydından (yoksa kapanış yanıtından). */
interface SandikBilgisi {
  id: number;
  kayit: SandikDto | null;
  sandikNo: string;
  ad: string | null;
  durumId: number;
  kaliteOnayli: boolean;
  kaliteEtiketi: string | null;
  sahayaAktarildi: boolean;
  sahaUzerindenSevkEdildi: boolean;
  kapanmaTarihi: string | null;
  eksik: SandikEksikSayilari | null;
}

function durumDagilimi(satirlar: readonly GridUrunDto[]): GridDurumDilimi[] {
  const sayilar = new Map<number, { sayi: number; metin: string }>();
  for (const satir of satirlar) {
    const mevcut = sayilar.get(satir.gridDurumuId);
    if (mevcut) mevcut.sayi++;
    else sayilar.set(satir.gridDurumuId, { sayi: 1, metin: satir.gridDurumuMetni });
  }
  const dilimler: GridDurumDilimi[] = [];
  // Önce Grid Kapandı (kapatma kararı ona bakar), sonra tablodaki süzgeç sırası; tanımsızlar (Bekliyor…) gri ve sonda.
  const sira = [...GRID_DURUM_TANIMLARI].sort((a, b) =>
    Number(b.id === GridDurum.GridKapandi) - Number(a.id === GridDurum.GridKapandi));
  for (const tanim of sira) {
    const kayit = sayilar.get(tanim.id);
    if (!kayit) continue;
    dilimler.push({ durumId: tanim.id, etiket: tanim.value, renk: tanim.color, sayi: kayit.sayi });
    sayilar.delete(tanim.id);
  }
  for (const [durumId, kayit] of sayilar) {
    dilimler.push({ durumId, etiket: kayit.metin || '-', renk: SUREC_BOS_RENK, sayi: kayit.sayi });
  }
  return dilimler;
}

function kartOlustur(
  temel: Pick<GridSandikKarti,
    'anahtar' | 'tur' | 'sandikId' | 'sandik' | 'sandikNo' | 'ad' | 'ton' | 'durumAnahtari' | 'kaliteOnayli'
    | 'kaliteEtiketi' | 'kapanmaTarihi' | 'eksik'>,
  satirlar: readonly GridUrunDto[],
  kapanis: GridSandikKapanisDurumuDto | null,
): GridSandikKarti {
  const dagilim = durumDagilimi(satirlar);
  const acik = temel.ton === 'bos' || temel.ton === 'hazirlaniyor';
  return {
    ...temel,
    satirSayisi: satirlar.length,
    gridKapananSayisi: satirlar.filter(s => s.gridDurumuId === GridDurum.GridKapandi).length,
    sevkteSatirSayisi: satirlar.filter(s => s.gridSevkDurumuId === GridSevkDurum.SevkEdildi).length,
    dagilim,
    dagilimOzeti: dagilim.map(d => `${d.etiket} ${d.sayi}`).join(' · '),
    kapatilabilir: kapanis?.kapatilabilir === true,
    kapatmaAdayi: temel.tur === 'kayitli' && acik && satirlar.length > 0,
    kapanisKarari: kapanis ? (kapanis.kapatilabilir ? 'uygun' : 'engel') : null,
  };
}

/**
 * Sandık görünümünün kartları. Satırlar listedeki sandık süzgeciyle aynı anahtara (sandık numarası) göre gruplanır;
 * böylece kartın satır sayısı, karta tıklanınca açılan süzülü listenin satır sayısıdır ve kartların toplamı bütün
 * listenin satır sayısıdır. Bölünmüş ürünün her sandık parçası ayrı satırdır, iki kartta da sayılır; miktar toplanmaz.
 *
 * Sıra: sandık kayıtları doğal numara sırasıyla, sonra kaydı olmayan numaralar, en sonda numarasız satırlar. Kapanış
 * kararı yalnız sunucudan gelir (`kapanislar`, sandık kimliğiyle); kayıtsız ve numarasız kartlar kapatılamaz.
 */
export function gridSandikKartlari(
  sandiklar: readonly SandikDto[],
  urunler: readonly GridUrunDto[],
  kapanislar: readonly GridSandikKapanisDurumuDto[] | null,
): GridSandikKarti[] {
  const bilgiler = new Map<string, SandikBilgisi>();
  for (const s of sandiklar) {
    const anahtar = sandikNoAnahtari(s.sandikNo);
    if (!anahtar || bilgiler.has(anahtar)) continue;
    bilgiler.set(anahtar, {
      id: s.id, kayit: s, sandikNo: s.sandikNo.trim(), ad: s.ad?.trim() || null, durumId: s.durumId,
      kaliteOnayli: s.kaliteOnayliMi === true,
      kaliteEtiketi: s.kaliteOnayliMi === true ? sandikKaliteOnayMetni(s) : null,
      sahayaAktarildi: s.sahayaAktarildiMi === true,
      sahaUzerindenSevkEdildi: s.sahaUzerindenSevkEdildiMi === true,
      kapanmaTarihi: s.kapanmaTarihi ?? null,
      eksik: sandikEksikSayilari(s),
    });
  }
  // Sandık listesi alınamadıysa (ya da eksikse) kapanış yanıtı projenin bütün sandıklarını taşır.
  for (const k of kapanislar ?? []) {
    const anahtar = sandikNoAnahtari(k.sandikNo);
    if (!anahtar || bilgiler.has(anahtar)) continue;
    bilgiler.set(anahtar, {
      id: k.sandikId, kayit: null, sandikNo: k.sandikNo.trim(), ad: null, durumId: k.durumId, kaliteOnayli: false,
      kaliteEtiketi: null, sahayaAktarildi: false, sahaUzerindenSevkEdildi: false,
      kapanmaTarihi: null, eksik: null,
    });
  }
  const kararlar = new Map((kapanislar ?? []).map(k => [k.sandikId, k] as const));

  const gruplar = new Map<string, { sandikNo: string; satirlar: GridUrunDto[] }>();
  for (const urun of urunler) {
    const anahtar = sandikNoAnahtari(urun.sandikNo);
    const grup = gruplar.get(anahtar);
    if (grup) grup.satirlar.push(urun);
    else gruplar.set(anahtar, { sandikNo: (urun.sandikNo ?? '').trim(), satirlar: [urun] });
  }

  const kayitli: GridSandikKarti[] = [];
  for (const [anahtar, b] of bilgiler) {
    const ton: GridSandikTonu = b.sahaUzerindenSevkEdildi ? 'sevk'
      : b.sahayaAktarildi ? 'saha'
        : SANDIK_TONLARI[b.durumId] ?? 'bos';
    const durumAnahtari = b.sahaUzerindenSevkEdildi ? 'GRID_GORUNUM.DURUM_SAHA_SEVK'
      : b.sahayaAktarildi ? 'GRID_GORUNUM.DURUM_SAHAYA_AKTARILDI'
        : SANDIK_DURUM_ANAHTARLARI[b.durumId] ?? null;
    kayitli.push(kartOlustur(
      { anahtar: `s-${b.id}`, tur: 'kayitli', sandikId: b.id, sandik: b.kayit, sandikNo: b.sandikNo, ad: b.ad,
        ton, durumAnahtari,
        kaliteOnayli: b.kaliteOnayli, kaliteEtiketi: b.kaliteEtiketi,
        kapanmaTarihi: b.kapanmaTarihi, eksik: b.eksik },
      gruplar.get(anahtar)?.satirlar ?? [],
      kararlar.get(b.id) ?? null,
    ));
  }

  const kayitsiz: GridSandikKarti[] = [];
  let numarasiz: GridSandikKarti | null = null;
  for (const [anahtar, grup] of gruplar) {
    if (bilgiler.has(anahtar)) continue;
    const tur: GridSandikKartTuru = anahtar ? 'kayitsiz' : 'numarasiz';
    const kart = kartOlustur(
      { anahtar: anahtar ? `k-${anahtar}` : 'numarasiz', tur, sandikId: null, sandik: null, sandikNo: grup.sandikNo,
        ad: null,
        ton: 'kayitsiz', durumAnahtari: null, kaliteOnayli: false,
        kaliteEtiketi: null, kapanmaTarihi: null, eksik: null },
      grup.satirlar,
      null,
    );
    if (anahtar) kayitsiz.push(kart);
    else numarasiz = kart;
  }

  const sirala = (a: GridSandikKarti, b: GridSandikKarti) => sandikNoKarsilastir(a.sandikNo, b.sandikNo);
  return [...kayitli.sort(sirala), ...kayitsiz.sort(sirala), ...(numarasiz ? [numarasiz] : [])];
}

/** Sandık görünümünün durum süzgeci. */
export type GridSandikSuzgeci = '' | 'acik' | 'kapali' | 'sevk' | 'kapatilabilir';

/** Kartın hangi süzgeçlere girdiği: açık (boş/hazırlanıyor), kapalı, sevk edilmiş (saha dahil), kapatılabilir. */
export function sandikKartiSuzgeceUyar(kart: GridSandikKarti, suzgec: GridSandikSuzgeci): boolean {
  switch (suzgec) {
    case 'acik': return kart.ton === 'bos' || kart.ton === 'hazirlaniyor';
    case 'kapali': return kart.ton === 'kapali';
    case 'sevk': return kart.ton === 'sevk' || kart.ton === 'saha';
    case 'kapatilabilir': return kart.kapatilabilir;
    default: return true;
  }
}

/** Kartları süzgece ve aramaya (sandık numarası ya da adı) göre süzer; tam listedir, sayfalama yoktur. */
export function sandikKartlariniSuz(
  kartlar: readonly GridSandikKarti[], suzgec: GridSandikSuzgeci, arama: string,
): GridSandikKarti[] {
  const terim = arama.trim().toLocaleLowerCase('tr-TR');
  return kartlar.filter(k => sandikKartiSuzgeceUyar(k, suzgec) && (!terim
    || k.sandikNo.toLocaleLowerCase('tr-TR').includes(terim)
    || (k.ad ?? '').toLocaleLowerCase('tr-TR').includes(terim)));
}
