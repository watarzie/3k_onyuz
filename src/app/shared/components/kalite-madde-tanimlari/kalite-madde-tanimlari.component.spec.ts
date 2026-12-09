import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ConfirmService } from '../../../core/services/confirm.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, KALITE_MADDE_EN_FAZLA, KaliteMaddeTanimiDto } from '../../models';
import { KaliteMaddeTanimlariComponent } from './kalite-madde-tanimlari.component';

/** Kimlikler 11, 12, 13…; sıra listedeki yeri. */
function tanimlar(...basliklar: string[]): KaliteMaddeTanimiDto[] {
  return basliklar.map((baslik, i) => ({
    id: 11 + i, baslik, aciklama: i === 0 ? 'İlk maddenin açıklaması.' : null, sira: i + 1,
  }));
}

describe('Kalite kontrol maddesi tanımları düzenleyicisi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let liste: KaliteMaddeTanimiDto[];

  const yanit = (value: KaliteMaddeTanimiDto[]) => of<ApiResult<KaliteMaddeTanimiDto[]>>({ isSuccess: true, value });

  beforeEach(() => {
    liste = tanimlar('Proje doğrulama', 'Ambalajlama', 'Mühür kontrolü');
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'kaliteMaddeTanimlari', 'kaliteMaddeTanimiEkle', 'kaliteMaddeTanimiGuncelle', 'kaliteMaddeTanimiKaldir',
      'kaliteMaddeTanimlariSirala',
    ]);
    sandikApi.kaliteMaddeTanimlari.and.callFake(() => yanit(liste));
    sandikApi.kaliteMaddeTanimiEkle.and.callFake((dto) =>
      yanit([...liste, { id: 99, baslik: dto.baslik, aciklama: dto.aciklama ?? null, sira: liste.length + 1 }]));
    sandikApi.kaliteMaddeTanimiGuncelle.and.callFake((id, dto) =>
      yanit(liste.map((t) => (t.id === id ? { ...t, baslik: dto.baslik, aciklama: dto.aciklama ?? null } : t))));
    sandikApi.kaliteMaddeTanimiKaldir.and.callFake((id) =>
      yanit(liste.filter((t) => t.id !== id).map((t, i) => ({ ...t, sira: i + 1 }))));
    sandikApi.kaliteMaddeTanimlariSirala.and.callFake((ids) =>
      yanit(ids.map((id, i) => ({ ...liste.find((t) => t.id === id)!, sira: i + 1 }))));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [KaliteMaddeTanimlariComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render() {
    const fixture = TestBed.createComponent(KaliteMaddeTanimlariComponent);
    let degisti = 0;
    fixture.componentInstance.degisti.subscribe(() => degisti++);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, c: fixture.componentInstance, degisti: () => degisti };
  }

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const bekle = () => new Promise<void>((r) => setTimeout(r));
  const satir = (el: HTMLElement, id: number) => el.querySelector<HTMLElement>(`.kmt-satir[data-tanim="${id}"]`)!;
  const dugme = (el: HTMLElement, id: number, sinif: string) =>
    satir(el, id).querySelector<HTMLButtonElement>(`.${sinif}`)!;
  const basliklar = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.kmt-satir .kmt-baslik')).map((b) => metin(b));
  function yaz(el: HTMLElement, secici: string, deger: string) {
    const alan = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(secici)!;
    alan.value = deger;
    alan.dispatchEvent(new Event('input'));
  }

  it('açılışta listeyi sırayla yükler; kenar satırlarda taşıma düğmeleri kapalı; erişilebilir adlar', () => {
    liste = [...liste].reverse().map((t, i) => ({ ...t, sira: 3 - i }));
    const { el } = render();
    expect(sandikApi.kaliteMaddeTanimlari).toHaveBeenCalledTimes(1);
    expect(basliklar(el)).toEqual(['1. Proje doğrulama', '2. Ambalajlama', '3. Mühür kontrolü']);
    expect(metin(satir(el, 11).querySelector('.kmt-madde-aciklama'))).toBe('İlk maddenin açıklaması.');
    expect(satir(el, 12).querySelector('.kmt-madde-aciklama')).toBeNull();
    expect(dugme(el, 11, 'kmt-yukari').disabled).toBeTrue();
    expect(dugme(el, 11, 'kmt-asagi').disabled).toBeFalse();
    expect(dugme(el, 13, 'kmt-asagi').disabled).toBeTrue();
    expect(dugme(el, 12, 'kmt-kaldir').getAttribute('aria-label')).toBe('Kaldır: 2. Ambalajlama');
    expect(el.querySelector<HTMLButtonElement>('.kmt-ekle')!.disabled).toBeFalse();
  });

  it('ekle: form açılır, başlık boşken Ekle kapalı; gönderince güncel liste yazılır, form kapanır', () => {
    const { fixture, el, degisti } = render();
    el.querySelector<HTMLButtonElement>('.kmt-ekle')!.click();
    fixture.detectChanges();
    const kaydet = () => el.querySelector<HTMLButtonElement>('.kmt-kaydet')!;
    expect(el.querySelector('.kmt-satir--yeni form')).not.toBeNull();
    expect(kaydet().disabled).toBeTrue();
    // Form açıkken satır işlemleri kapalı (tek düzenleme).
    expect(dugme(el, 12, 'kmt-duzenle').disabled).toBeTrue();

    yaz(el, '#kmt-baslik', '  Etiket kontrolü  ');
    fixture.detectChanges();
    kaydet().click();
    fixture.detectChanges();

    expect(sandikApi.kaliteMaddeTanimiEkle).toHaveBeenCalledOnceWith({ baslik: 'Etiket kontrolü', aciklama: null });
    expect(basliklar(el)).toContain('4. Etiket kontrolü');
    expect(el.querySelector('form')).toBeNull();
    expect(toast.success).toHaveBeenCalledOnceWith('Madde eklendi.');
    expect(degisti()).toBe(1);
  });

  it('düzenle: değişmeden Kaydet kapalı; başlık ve açıklama gönderilir, liste yanıtla yazılır', () => {
    const { fixture, el, degisti } = render();
    dugme(el, 12, 'kmt-duzenle').click();
    fixture.detectChanges();
    const kaydet = () => el.querySelector<HTMLButtonElement>('.kmt-kaydet')!;
    expect(el.querySelector<HTMLInputElement>('#kmt-baslik')!.value).toBe('Ambalajlama');
    expect(kaydet().disabled).toBeTrue();

    yaz(el, '#kmt-baslik', 'Ambalajlama ve sabitleme');
    yaz(el, 'textarea', 'Takozlar ve gergi bantları.');
    fixture.detectChanges();
    kaydet().click();
    fixture.detectChanges();

    expect(sandikApi.kaliteMaddeTanimiGuncelle).toHaveBeenCalledOnceWith(12, {
      baslik: 'Ambalajlama ve sabitleme', aciklama: 'Takozlar ve gergi bantları.',
    });
    expect(basliklar(el)).toContain('2. Ambalajlama ve sabitleme');
    expect(toast.success).toHaveBeenCalledOnceWith('Madde güncellendi.');
    expect(degisti()).toBe(1);
  });

  it('formdan vazgeç: istek atılmaz; taslakVar formdaki değişikliği bildirir', () => {
    const { fixture, el, c } = render();
    dugme(el, 11, 'kmt-duzenle').click();
    fixture.detectChanges();
    expect(c.taslakVar()).toBeFalse();
    yaz(el, '#kmt-baslik', 'Başka');
    fixture.detectChanges();
    expect(c.taslakVar()).toBeTrue();
    el.querySelector<HTMLButtonElement>('.kmt-vazgec')!.click();
    fixture.detectChanges();
    expect(el.querySelector('form')).toBeNull();
    expect(c.taslakVar()).toBeFalse();
    expect(sandikApi.kaliteMaddeTanimiGuncelle).not.toHaveBeenCalled();
  });

  it('kaldır: sorulur (madde adı kaçışlanır); vazgeçilirse istek yok, onaylanırsa pasifleştirilir', async () => {
    liste = tanimlar('<b>Mühür</b>', 'Ambalajlama');
    const { fixture, el, degisti } = render();

    confirm.ask.and.resolveTo(false);
    dugme(el, 11, 'kmt-kaldir').click();
    await bekle();
    const soru = confirm.ask.calls.mostRecent().args[0];
    expect(soru.title).toBe('Maddeyi Kaldır');
    expect(soru.message).toContain('&lt;b&gt;Mühür&lt;/b&gt;');
    expect(soru.message).toContain('geçmiş işaretler kalır. Onaylı sandıklar etkilenmez.');
    expect(sandikApi.kaliteMaddeTanimiKaldir).not.toHaveBeenCalled();

    confirm.ask.and.resolveTo(true);
    dugme(el, 11, 'kmt-kaldir').click();
    await bekle();
    fixture.detectChanges();
    expect(sandikApi.kaliteMaddeTanimiKaldir).toHaveBeenCalledOnceWith(11);
    expect(basliklar(el)).toEqual(['1. Ambalajlama']);
    expect(toast.success).toHaveBeenCalledOnceWith('Madde kaldırıldı.');
    expect(degisti()).toBe(1);
    // Tek madde kaldı: kaldırılamaz.
    expect(dugme(el, 12, 'kmt-kaldir').disabled).toBeTrue();
  });

  it('sırala: aşağı taşı bütün kimlikleri yeni sırayla gönderir; duyuru yazılır', () => {
    const { fixture, el, degisti } = render();
    dugme(el, 11, 'kmt-asagi').click();
    fixture.detectChanges();
    expect(sandikApi.kaliteMaddeTanimlariSirala).toHaveBeenCalledOnceWith([12, 11, 13]);
    expect(basliklar(el)).toEqual(['1. Ambalajlama', '2. Proje doğrulama', '3. Mühür kontrolü']);
    expect(metin(el.querySelector('.kmt-duyuru'))).toBe('"Proje doğrulama" 2. sıraya taşındı.');
    expect(toast.success).not.toHaveBeenCalled();
    expect(degisti()).toBe(1);
  });

  it('istek sürerken bütün işlemler kilitli ve meşgul; ikinci istek atılmaz', () => {
    const cevap = new Subject<ApiResult<KaliteMaddeTanimiDto[]>>();
    sandikApi.kaliteMaddeTanimlariSirala.and.returnValue(cevap);
    const { fixture, el, c } = render();
    dugme(el, 12, 'kmt-yukari').click();
    fixture.detectChanges();
    expect(c.mesgul()).toBeTrue();
    expect(satir(el, 12).classList).toContain('is-bekliyor');
    expect(Array.from(el.querySelectorAll<HTMLButtonElement>('.kmt-satir button')).every((b) => b.disabled)).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.kmt-ekle')!.disabled).toBeTrue();
    c.tasi(c.satirlar()[2], -1);
    expect(sandikApi.kaliteMaddeTanimlariSirala).toHaveBeenCalledTimes(1);

    cevap.next({ isSuccess: true, value: liste });
    fixture.detectChanges();
    expect(c.mesgul()).toBeFalse();
  });

  it('409 eşzamanlı değişiklik: sunucu mesajı, form kapanır, liste yeniden yüklenir', () => {
    sandikApi.kaliteMaddeTanimiGuncelle.and.returnValue(of({
      isSuccess: false, statusCode: 409, error: 'Madde listesi başka bir kullanıcı tarafından değiştirildi.',
    }));
    const { fixture, el, degisti } = render();
    dugme(el, 11, 'kmt-duzenle').click();
    fixture.detectChanges();
    yaz(el, '#kmt-baslik', 'Yeni başlık');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.kmt-kaydet')!.click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledOnceWith('Madde listesi başka bir kullanıcı tarafından değiştirildi.');
    expect(el.querySelector('form')).toBeNull();
    expect(sandikApi.kaliteMaddeTanimlari).toHaveBeenCalledTimes(2);
    expect(degisti()).toBe(0);
  });

  it('400 (ör. sınır): sunucu mesajı, form ve taslak korunur', () => {
    sandikApi.kaliteMaddeTanimiEkle.and.returnValue(of({
      isSuccess: false, statusCode: 400, error: 'En fazla 20 aktif kalite kontrol maddesi olabilir.',
    }));
    const { fixture, el, c } = render();
    el.querySelector<HTMLButtonElement>('.kmt-ekle')!.click();
    fixture.detectChanges();
    yaz(el, '#kmt-baslik', 'Fazladan madde');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.kmt-kaydet')!.click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledOnceWith('En fazla 20 aktif kalite kontrol maddesi olabilir.');
    expect(el.querySelector<HTMLInputElement>('#kmt-baslik')!.value).toBe('Fazladan madde');
    expect(c.taslakVar()).toBeTrue();
    expect(sandikApi.kaliteMaddeTanimlari).toHaveBeenCalledTimes(1);
  });

  it(`${KALITE_MADDE_EN_FAZLA} maddede "Madde ekle" kapalı ve nedenini söyler`, () => {
    liste = tanimlar(...Array.from({ length: KALITE_MADDE_EN_FAZLA }, (_, i) => `Madde ${i + 1}`));
    const { el } = render();
    const ekle = el.querySelector<HTMLButtonElement>('.kmt-ekle')!;
    expect(ekle.disabled).toBeTrue();
    expect(ekle.getAttribute('aria-describedby')).toBe('kmt-sinir');
    expect(metin(el.querySelector('#kmt-sinir'))).toBe(`En fazla ${KALITE_MADDE_EN_FAZLA} madde olabilir.`);
  });

  it('yükleme hatası: mesaj ve "Tekrar dene" yeniden yükler', () => {
    sandikApi.kaliteMaddeTanimlari.and.returnValue(of({ isSuccess: false, error: 'Sunucu hatası.' }));
    const { fixture, el } = render();
    expect(toast.error).toHaveBeenCalledOnceWith('Sunucu hatası.');
    sandikApi.kaliteMaddeTanimlari.and.callFake(() => yanit(liste));
    el.querySelector<HTMLButtonElement>('.kmt-tekrar')!.click();
    fixture.detectChanges();
    expect(basliklar(el).length).toBe(3);
  });
});
