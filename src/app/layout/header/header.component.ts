import { DatePipe, NgClass } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  HostListener,
  inject,
  NgZone,
  OnDestroy,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subject, Subscription, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BildirimService } from '../../core/services/bildirim.service';
import { BildirimSesiService } from '../../core/services/bildirim-sesi.service';
import { OnayService } from '../../core/services/onay.service';
import { PermissionService } from '../../core/services/permission.service';
import { TranslationService } from '../../core/services/translation.service';
import { BildirimDto, BildirimTipi } from '../../shared/models';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { ToggleService } from '../../core/services/toggle.service';
import { YETKI } from '../../core/constants/yetki-kodlari';
import { GenelAramaComponent } from '../genel-arama/genel-arama.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [TranslatePipe, RouterLink, NgClass, DatePipe, GenelAramaComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent implements OnInit, OnDestroy {
  toggleService = inject(ToggleService);
  auth = inject(AuthService);
  ts = inject(TranslationService);
  permissions = inject(PermissionService);
  onayService = inject(OnayService);
  bildirimService = inject(BildirimService);
  bildirimSesi = inject(BildirimSesiService);
  private router = inject(Router);

  isSticky = signal(false);
  isProfileOpen = signal(false);
  isLangOpen = signal(false);
  isNotificationOpen = signal(false);
  bekleyenIslemSayisi = signal(0);
  markingAllRead = signal(false);
  /** "Dinle" çanı çalamadıysa (tarayıcı sesi engelledi ya da ses bağlamı yok) kısa uyarı gösterilir. */
  bildirimSesiCalinamadi = signal(false);

  notificationBadgeCount = computed(() =>
    this.bildirimService.toplamOkunmamis() + (this.canSeeApprovalQueue ? this.bekleyenIslemSayisi() : 0)
  );

  /** Kenar menünün masaüstü kırılımı (sidebar ile aynı); hamburgerin anlamı genişliğe göre değişir. */
  private readonly masaustuSorgusu: MediaQueryList | null =
    typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1200px)') : null;
  private readonly masaustu = signal(this.masaustuSorgusu?.matches ?? false);

  /** Hamburger aria-expanded: masaüstünde "toggled" = daraltılmış, mobilde "toggled" = açık. */
  readonly menuGenis = computed(() =>
    this.masaustu() ? !this.toggleService.isSidebarToggled() : this.toggleService.isSidebarToggled()
  );

  /** Hamburgerin yapacağı işi söyleyen etiket anahtarı. */
  readonly menuDugmesiEtiketi = computed(() => {
    const toggled = this.toggleService.isSidebarToggled();
    if (this.masaustu()) return toggled ? 'SIDEBAR.MENU_GENISLET' : 'SIDEBAR.MENU_DARALT';
    return toggled ? 'SIDEBAR.MENUYU_KAPAT' : 'SIDEBAR.MENU_AC';
  });

  private approvalUpdateSubscription?: Subscription;
  private permissionUpdateSubscription?: Subscription;
  private reconnectSubscription?: Subscription;
  /** Son bilinen bekleyen onay sayısı; `null` iken sıradaki sayı sessiz tabandır. */
  private onaySayisiTabani: number | null = null;
  /** Onay sayısı istekleri tek akışta: yeni istek eskisini iptal eder, bayat yanıt yazılmaz. */
  private readonly onaySayisiIstegi = new Subject<void>();

  get canSeeApprovalQueue(): boolean {
    return this.permissions.hasAccess(YETKI.ONAY.MERKEZI);
  }

  constructor() {
    // Kaydırma Angular zone'u dışında dinlenir: her kaydırma olayı bütün sayfada değişiklik denetimi başlatmaz.
    // Yalnız eşik geçilince sinyal değişir ve başlık yeniden çizilir.
    const kaydirildi = () => {
      const yapiskan = window.scrollY >= 50;
      if (yapiskan !== this.isSticky()) this.isSticky.set(yapiskan);
    };
    inject(NgZone).runOutsideAngular(() => window.addEventListener('scroll', kaydirildi, { passive: true }));
    inject(DestroyRef).onDestroy(() => window.removeEventListener('scroll', kaydirildi));

    const masaustuSorgusu = this.masaustuSorgusu;
    if (masaustuSorgusu) {
      const kirilimDegisti = (olay: MediaQueryListEvent) => this.masaustu.set(olay.matches);
      masaustuSorgusu.addEventListener('change', kirilimDegisti);
      inject(DestroyRef).onDestroy(() => masaustuSorgusu.removeEventListener('change', kirilimDegisti));
    }

    this.onaySayisiIstegi
      .pipe(
        switchMap(() => this.onayService.getBekleyenSayisi()),
        takeUntilDestroyed()
      )
      .subscribe(res => this.onaySayisiGeldi(res.isSuccess ? res.value ?? 0 : null));

    effect(() => {
      if (this.canSeeApprovalQueue) {
        // Yalnız izin değişimi izlenir; istek akışının okuduğu sinyaller bu effect'e bağlanmaz.
        untracked(() => this.fetchApprovalCount());
      } else {
        this.bekleyenIslemSayisi.set(0);
        this.onaySayisiTabani = null;
      }
    });
  }

  ngOnInit(): void {
    // Yeniden bağlanınca gelen ilk sayı, bağlantı kapalıyken birikenler için çan çalmaz.
    this.reconnectSubscription = this.bildirimService.yenidenBaglandi$.subscribe(() => {
      this.onaySayisiTabani = null;
    });
    this.bildirimService.connectToStream();
    this.approvalUpdateSubscription = this.bildirimService.onayGuncellendi$.subscribe(() => {
      if (this.canSeeApprovalQueue) this.fetchApprovalCount();
    });
    this.permissionUpdateSubscription = this.bildirimService.yetkiGuncellendi$.subscribe(() => {
      // Yetki kapsamı genişleyince görünür hâle gelen eski talepler için çan çalmaz.
      this.onaySayisiTabani = null;
      void this.permissions.refreshPermissions();
    });
  }

  ngOnDestroy(): void {
    this.approvalUpdateSubscription?.unsubscribe();
    this.permissionUpdateSubscription?.unsubscribe();
    this.reconnectSubscription?.unsubscribe();
    this.bildirimService.disconnectStream();
  }

  fetchApprovalCount(): void {
    if (!this.canSeeApprovalQueue) return;

    this.onaySayisiIstegi.next();
  }

  private onaySayisiGeldi(sayi: number | null): void {
    if (sayi === null || !this.canSeeApprovalQueue) return;

    // Onaylayıcıya yeni talep düştüğünde çan çalar; azalma ve ilk sayı sessizdir.
    const taban = this.onaySayisiTabani;
    if (taban !== null && sayi > taban) this.bildirimSesi.cal();
    this.onaySayisiTabani = sayi;
    this.bekleyenIslemSayisi.set(sayi);
  }

  bildirimSesiniDegistir(): void {
    this.bildirimSesi.degistir();
  }

  bildirimSesiniDinle(): void {
    this.bildirimSesiCalinamadi.set(false);
    void this.bildirimSesi.onizle().then(caldi => this.bildirimSesiCalinamadi.set(!caldi));
  }

  toggle(): void {
    this.toggleService.toggle();
  }

  toggleProfile(): void {
    this.isProfileOpen.update(value => !value);
  }

  toggleLang(): void {
    this.isLangOpen.update(value => !value);
  }

  toggleNotification(): void {
    this.isNotificationOpen.update(value => !value);
    if (this.isNotificationOpen()) this.bildirimService.loadUnread();
  }

  openNotification(bildirim: BildirimDto): void {
    this.isNotificationOpen.set(false);
    void this.router.navigate(['/bildirimler', bildirim.id]);
  }

  openNotificationCenter(): void {
    this.isNotificationOpen.set(false);
  }

  markAllAsRead(): void {
    if (this.markingAllRead() || this.bildirimService.toplamOkunmamis() === 0) return;

    this.markingAllRead.set(true);
    this.bildirimService.markAllAsRead().subscribe(() => this.markingAllRead.set(false));
  }

  getBildirimIcon(tipId: BildirimTipi): string {
    return tipId === BildirimTipi.CekiRevizyonuYuklendi
      ? 'ri-file-edit-line'
      : 'ri-file-excel-2-line';
  }

  getBildirimClass(tipId: BildirimTipi): string {
    return tipId === BildirimTipi.CekiRevizyonuYuklendi ? 'revision' : 'upload';
  }

  switchLang(lang: string): void {
    this.ts.switchLanguage(lang);
    this.isLangOpen.set(false);
  }

  logout(): void {
    this.auth.cikisYap();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.profile-menu') && this.isProfileOpen()) this.isProfileOpen.set(false);
    if (!target.closest('.lang-menu') && this.isLangOpen()) this.isLangOpen.set(false);
    if (!target.closest('.notification-wrapper') && this.isNotificationOpen()) {
      this.isNotificationOpen.set(false);
    }
  }
}
