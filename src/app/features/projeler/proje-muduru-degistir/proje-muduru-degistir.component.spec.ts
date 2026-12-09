import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { ProjeMuduruService } from '../../../core/services/proje-muduru.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ToastService } from '../../../core/services/toast.service';
import { ApiResult, ProjeDto, ProjeMuduruAdayi, ProjeMuduruAtamaSonucu } from '../../../shared/models';
import { ADAY_ARAMA_GECIKMESI, ProjeMuduruDegistirComponent } from './proje-muduru-degistir.component';

describe('ProjeMuduruDegistirComponent', () => {
  let api: jasmine.SpyObj<ProjeService>;
  let muduruApi: jasmine.SpyObj<ProjeMuduruService>;
  let toast: jasmine.SpyObj<ToastService>;
  // Sentetik adlar ve roller.
  const proje = (ek: Partial<ProjeDto> = {}): ProjeDto => ({
    id: 11, projeNo: 'P-11', musteri: 'GE', projeTipiId: ProjeTipi.Normal,
    projeMuduruKullaniciId: 5, projeMuduru: 'Deniz Örnek', cekidekiProjeMuduru: null, ...ek,
  } as ProjeDto);
  const adaylar: ProjeMuduruAdayi[] = [
    { id: 5, adSoyad: 'Deniz Örnek', rolAdi: 'Proje Yöneticisi' },
    { id: 7, adSoyad: 'Ece Deneme', rolAdi: 'Planlama' },
    { id: 8, adSoyad: 'Ece Deneme', rolAdi: 'Saha Sorumlusu' },
  ];

  function kur(p: ProjeDto = proje(), liste: ApiResult<ProjeMuduruAdayi[]> = { isSuccess: true, value: adaylar }) {
    api = jasmine.createSpyObj<ProjeService>('ProjeService', ['projeMuduruAta']);
    muduruApi = jasmine.createSpyObj<ProjeMuduruService>('ProjeMuduruService', ['adaylar']);
    muduruApi.adaylar.and.returnValue(of(liste));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
    TestBed.configureTestingModule({
      imports: [ProjeMuduruDegistirComponent],
      providers: [
        { provide: ProjeService, useValue: api },
        { provide: ProjeMuduruService, useValue: muduruApi },
        { provide: ToastService, useValue: toast },
      ],
    });
    const fixture: ComponentFixture<ProjeMuduruDegistirComponent> = TestBed.createComponent(ProjeMuduruDegistirComponent);
    fixture.componentRef.setInput('proje', p);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const kaydedilen: ProjeMuduruAtamaSonucu[] = [];
    let kapanma = 0;
    c.kaydedildi.subscribe((s) => kaydedilen.push(s));
    c.kapandi.subscribe(() => kapanma++);
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, c, el, kaydedilen, kapanma: () => kapanma };
  }

  const sonuc = (ek: Partial<ProjeMuduruAtamaSonucu> = {}): ProjeMuduruAtamaSonucu =>
    ({ projeId: 11, kullaniciId: 7, kullaniciAdSoyad: 'Ece Deneme', yazilisHatirlandi: false, ...ek });

  it('projeyi, mevcut müdürü ve adayları ad + rol adıyla gösterir; mevcut müdür işaretlidir, yeni ad alanı yoktur', () => {
    const { el } = kur();
    expect(muduruApi.adaylar).toHaveBeenCalledOnceWith('');
    expect(el.querySelector('[data-mevcut-mudur]')?.textContent?.trim()).toBe('Deniz Örnek');
    expect(el.querySelector('h5')?.textContent?.trim()).toBe('Proje müdürünü ata / değiştir');
    const satirlar = Array.from(el.querySelectorAll('[data-aday]')).map((s) => [
      s.querySelector('strong')?.textContent?.trim(), s.querySelector('small')?.textContent?.trim(),
    ]);
    // Aynı ad iki kişide rol adıyla ayırt edilir.
    expect(satirlar).toEqual([
      ['Deniz Örnek', 'Proje Yöneticisi'], ['Ece Deneme', 'Planlama'], ['Ece Deneme', 'Saha Sorumlusu'],
    ]);
    const mevcut = el.querySelectorAll('[data-mevcut]');
    expect(mevcut.length).toBe(1);
    expect(mevcut[0].closest('[data-aday]')?.getAttribute('data-aday')).toBe('5');
    expect(mevcut[0].textContent?.trim()).toBe('Şu anki müdür');
    expect(el.querySelector('[data-alan="yeniAd"], [data-yontem]')).toBeNull();
    expect(el.querySelector('[data-cekide-bilgi]')).toBeNull();
    expect(el.querySelector('[data-aday-sinir]')).toBeNull();
  });

  it('arama yazma bitince (gecikmeyle) tek istek gönderir; önceki istek iptal edilir', fakeAsync(() => {
    const { c } = kur();
    const ilk = new Subject<ApiResult<ProjeMuduruAdayi[]>>();
    const ikinci = new Subject<ApiResult<ProjeMuduruAdayi[]>>();
    muduruApi.adaylar.and.returnValues(ilk, ikinci);
    c.aramaDegisti('E');
    c.aramaDegisti('Ec');
    tick(ADAY_ARAMA_GECIKMESI - 1);
    expect(muduruApi.adaylar).toHaveBeenCalledTimes(1);
    tick(1);
    expect(muduruApi.adaylar.calls.mostRecent().args).toEqual(['Ec']);
    c.aramaDegisti('  Ece ');
    tick(ADAY_ARAMA_GECIKMESI);
    expect(muduruApi.adaylar.calls.mostRecent().args).toEqual(['Ece']);
    expect(ilk.observed).toBeFalse();
    ikinci.next({ isSuccess: true, value: [adaylar[1]] });
    expect(c.adaylar()).toEqual([adaylar[1]]);
    // Aynı kırpılmış metin yeniden istemez.
    c.aramaDegisti('Ece');
    tick(ADAY_ARAMA_GECIKMESI);
    expect(muduruApi.adaylar).toHaveBeenCalledTimes(3);
  }));

  it('aday listesi boş, hatalı ya da sınırdaysa bunu söyler', () => {
    let k = kur(proje(), { isSuccess: true, value: [] });
    expect(k.el.querySelector('[data-aday-bos]')?.textContent?.trim()).toBe('Aramaya uyan kullanıcı yok.');
    TestBed.resetTestingModule();
    k = kur(proje(), { isSuccess: false, error: 'Bu işlem için yetkiniz yok.' });
    expect(k.el.querySelector('[data-aday-hatasi]')?.textContent?.trim()).toBe('Bu işlem için yetkiniz yok.');
    TestBed.resetTestingModule();
    const elli = Array.from({ length: 50 }, (_, i) => ({ id: 100 + i, adSoyad: `Kullanıcı ${i}`, rolAdi: 'Rol' }));
    k = kur(proje(), { isSuccess: true, value: elli });
    expect(k.el.querySelectorAll('[data-aday]').length).toBe(50);
    expect(k.el.querySelector('[data-aday-sinir]')).not.toBeNull();
  });

  it('çekide okunan ad varsa hatırlanma notu düz metinle gösterilir', () => {
    const { el } = kur(proje({ cekidekiProjeMuduru: '<b>D.</b> ÖRNEK' }));
    const not = el.querySelector('[data-cekide-bilgi]')!;
    expect(not.textContent?.trim()).toBe(
      'Çekide: <b>D.</b> ÖRNEK — atadığınız kullanıcı bu yazılış için hatırlanır; aynı yazılışla gelen sonraki '
      + 'çekiler otomatik atanır.');
    expect(not.querySelector('b')).toBeNull();
  });

  it('çekide ad varsa mevcut müdüre yeniden atama serbesttir (yazılış hatırlatılır)', () => {
    const { c } = kur(proje({ cekidekiProjeMuduru: 'D. ORNEK' }));
    api.projeMuduruAta.and.returnValue(of({ isSuccess: true, value: sonuc({
      kullaniciId: 5, kullaniciAdSoyad: 'Deniz Örnek', yazilisHatirlandi: true }) }));
    c.kullaniciSec(5);
    c.kaydet();
    expect(c.alanHatasi()).toBeNull();
    expect(api.projeMuduruAta).toHaveBeenCalledOnceWith(11, { kullaniciId: 5 });
    expect(toast.success).toHaveBeenCalledWith(
      'Proje müdürü atandı: Deniz Örnek. Çekideki yazılış bu kullanıcı için hatırlandı; sonraki çekiler otomatik atanır.');
  });

  it('çekide ad yoksa seçim zorunludur ve mevcut müdür yeniden seçilemez; istek gitmez', () => {
    const { fixture, c, el } = kur();
    c.kaydet();
    fixture.detectChanges();
    expect(c.alanHatasi()).toBe('PROJE_MUDURU.KULLANICI_SECIN');
    expect(el.querySelector('#pmd-alan-hatasi')?.textContent?.trim()).toBe('Listeden bir kullanıcı seçin.');
    el.querySelector<HTMLInputElement>('[data-aday="5"] input')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#pmd-alan-hatasi')?.textContent?.trim()).toBe('Proje zaten bu kullanıcıya atanmış.');
    c.kaydet();
    expect(api.projeMuduruAta).not.toHaveBeenCalled();
  });

  it('seçilen kullanıcı yalnız kullaniciId ile gönderilir; başarıda bildirim ve kaydedildi', () => {
    const { fixture, c, el, kaydedilen } = kur();
    api.projeMuduruAta.and.returnValue(of({ isSuccess: true, value: sonuc({ kullaniciId: 8 }) }));
    el.querySelector<HTMLInputElement>('[data-aday="8"] input')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-aday="8"]')?.classList).toContain('is-secili');
    c.kaydet();
    expect(api.projeMuduruAta).toHaveBeenCalledOnceWith(11, { kullaniciId: 8 });
    expect(toast.success).toHaveBeenCalledWith('Proje müdürü atandı: Ece Deneme');
    expect(kaydedilen).toEqual([sonuc({ kullaniciId: 8 })]);
  });

  it('yazılış hatırlandıysa bildirim bunu söyler', () => {
    const { c } = kur(proje({ projeMuduruKullaniciId: null, projeMuduru: null, cekidekiProjeMuduru: 'D. ÖRNEK' }));
    api.projeMuduruAta.and.returnValue(of({ isSuccess: true, value: sonuc({ yazilisHatirlandi: true }) }));
    c.kullaniciSec(7);
    c.kaydet();
    expect(api.projeMuduruAta).toHaveBeenCalledOnceWith(11, { kullaniciId: 7 });
    expect(toast.success).toHaveBeenCalledWith(
      'Proje müdürü atandı: Ece Deneme. Çekideki yazılış bu kullanıcı için hatırlandı; sonraki çekiler otomatik atanır.');
  });

  it('202 onaya alındı: bilgi verir ve kapanır, kaydedildi yayınlanmaz', () => {
    const { c, kaydedilen, kapanma } = kur();
    api.projeMuduruAta.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    c.kullaniciSec(7);
    c.kaydet();
    expect(toast.info).toHaveBeenCalledWith('İstek onaya gönderildi; onaylanınca uygulanır.');
    expect(toast.success).not.toHaveBeenCalled();
    expect(kaydedilen).toEqual([]);
    expect(kapanma()).toBe(1);
  });

  it('sunucu hatası pencerede gösterilir, pencere açık kalır', () => {
    const { fixture, c, el, kapanma } = kur();
    api.projeMuduruAta.and.returnValue(of({ isSuccess: false, statusCode: 404, error: 'Kullanıcı bulunamadı.' }));
    c.kullaniciSec(7);
    c.kaydet();
    fixture.detectChanges();
    expect(el.querySelector('[data-hata]')?.textContent?.trim()).toBe('Kullanıcı bulunamadı.');
    expect(kapanma()).toBe(0);
    expect(c.kaydediliyor()).toBeFalse();
  });
});
