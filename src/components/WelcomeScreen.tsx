import {
  ArrowRight,
  Cloud,
  FileSpreadsheet,
  Moon,
  QrCode,
  Smartphone,
  Sun,
} from 'lucide-react';
import { QrCanvas } from './QrCanvas';

interface WelcomeScreenProps {
  isSignedIn: boolean;
  accountLabel: string | null;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onStartWorkspace: (dontShowAgain: boolean) => void;
  onOpenAuthModal: () => void;
  onOpenAutoClickTab: () => void;
}

const FEATURE_ITEMS = [
  {
    number: '01.',
    title: 'Bảng tính Excel tích hợp trực tiếp',
    description:
      'Dán nhanh hàng trăm dòng từ Excel bằng Ctrl+V hoặc nhập tệp .xlsx / .csv. Tự động nhận diện cột Mã sản phẩm và Số lượng, cho phép sửa trực tiếp từng ô.',
    icon: FileSpreadsheet,
  },
  {
    number: '02.',
    title: 'Trình chạy mã QR tự động & In lưới A4/A5',
    description:
      'Phát tuần tự từng mã QR theo nhịp giây cài sẵn, tự lặp theo số lượng hoặc nhảy bước, có chế độ Toàn màn hình tương phản cao và xuất lưới in A4/A5.',
    icon: QrCode,
  },
  {
    number: '03.',
    title: 'App Android Auto Click & HUD nổi',
    description:
      'Ứng dụng điện thoại không cần root với giao diện Sáng/Tối, kéo thả nhiều điểm chạm trực tiếp lên màn hình và thu gọn thành bong bóng nổi gọn gàng.',
    icon: Smartphone,
  },
  {
    number: '04.',
    title: 'Đăng nhập Web bằng Quét QR trên App Mobile',
    description:
      'Chỉ cần mở app QRBatch đã đăng nhập trên điện thoại rồi quét mã QR hiển thị trên màn hình Web để xác nhận đăng nhập ngay mà không cần gõ mật khẩu.',
    icon: Cloud,
  },
];

export function WelcomeScreen({
  isSignedIn,
  accountLabel,
  theme = 'light',
  onToggleTheme,
  onStartWorkspace,
  onOpenAuthModal,
  onOpenAutoClickTab,
}: WelcomeScreenProps) {
  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] text-[#131b2e] dark:text-[#f1f5f9] flex flex-col transition-colors">
      {/* Stitch Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md border-b border-[#c3c6d7] dark:border-[#2a364f]">
        <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-7 h-7 rounded-lg bg-[#2563eb] flex items-center justify-center text-white shadow-xs">
              <QrCode className="w-4 h-4" />
            </span>
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9] whitespace-nowrap">
              QRBatch
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-9 h-9 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors shrink-0 cursor-pointer"
                title={
                  theme === 'dark'
                    ? 'Chuyển sang giao diện Sáng'
                    : 'Chuyển sang giao diện Tối'
                }
                aria-label={
                  theme === 'dark'
                    ? 'Chuyển sang giao diện Sáng'
                    : 'Chuyển sang giao diện Tối'
                }
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#fbbf24]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#004ac6]" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="h-9 sm:h-auto px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[116px] sm:max-w-none truncate"
            >
              {isSignedIn && accountLabel ? (
                accountLabel
              ) : (
                <>
                  <span className="sm:hidden">Đăng nhập</span>
                  <span className="hidden sm:inline">Đăng nhập QR / Google</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onStartWorkspace(true)}
              className="h-9 sm:h-auto inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <span className="sm:hidden">Bắt đầu</span>
              <span className="hidden sm:inline">Vào trình chạy QR</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Onboarding Body */}
      <main className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-14 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] space-y-8 sm:space-y-12">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-4 sm:space-y-5">
            <p className="text-xs font-semibold text-[#004ac6] dark:text-[#60a5fa] tracking-wide">
              Chào mừng đến với QRBatch · Web &amp; App Android đồng bộ
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9] leading-tight [text-wrap:balance]">
              Chạy mã QR hàng loạt từ Excel và tự động chạm đồng bộ trên điện thoại.
            </h1>
            <p className="text-sm sm:text-base text-[#434655] dark:text-[#b6c2d9] leading-relaxed max-w-2xl">
              Nhập danh sách mã sản phẩm, đặt nhịp phát QR tự động trên máy tính,
              sau đó quét mã QR bằng ứng dụng{' '}
              <span className="font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                QRBatch Auto Click
              </span>{' '}
              để đăng nhập và đồng bộ thông số ngay lập tức mà không cần gõ mật
              khẩu.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={() => onStartWorkspace(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 text-sm font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <span>Bắt đầu sử dụng ngay</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenAuthModal}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 text-sm font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] hover:bg-[#f2f3ff] dark:hover:bg-[#172033] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa]" />
                <span>Đăng nhập bằng Quét QR</span>
              </button>

              <button
                type="button"
                onClick={onOpenAutoClickTab}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 sm:py-3 text-sm font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Tải App Android APK</span>
              </button>
            </div>
          </div>

          {/* Right Visual Anchor: Live Mechanism Preview */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-2xl p-4 sm:p-6 shadow-[0_1px_2px_rgba(19,27,46,0.04)] flex flex-col justify-between gap-4 sm:gap-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#c3c6d7]/70 dark:border-[#2a364f] pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Quy trình đồng bộ 3 bước
                </h2>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5">
                  Từ bảng Excel đến thao tác chạm tự động trên điện thoại
                </p>
              </div>
              <span className="text-xs font-mono text-[#737686] dark:text-[#8494b2] tabular-nums">
                Web ↔ Android
              </span>
            </div>

            <div className="flex items-center justify-center py-2">
              <div className="p-3 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl shadow-xs">
                <QrCanvas
                  value="QRBATCH-DEMO-SYNC"
                  size={152}
                  errorCorrectionLevel="M"
                />
              </div>
            </div>

            <ol className="space-y-2.5 text-xs text-[#434655] dark:text-[#b6c2d9] border-t border-[#c3c6d7]/70 dark:border-[#2a364f] pt-4">
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                  01
                </span>
                <span>
                  Dán danh sách Mã sản phẩm &amp; Số lượng vào bảng tính tích hợp
                  trên web QRBatch.
                </span>
              </li>
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                  02
                </span>
                <span>
                  Mở app{' '}
                  <strong className="text-[#131b2e] dark:text-[#f1f5f9]">QRBatch Auto Click</strong>{' '}
                  quét mã QR đăng nhập để nhận nhịp chạy &amp; tổng lượt tự động.
                </span>
              </li>
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                  03
                </span>
                <span>
                  Kéo điểm chạm vào nút xác nhận trên điện thoại và bấm Chạy đồng
                  thời trên cả hai thiết bị.
                </span>
              </li>
            </ol>
          </div>
        </section>

        {/* 4 Core Features Grid */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#c3c6d7] dark:border-[#2a364f] pb-4">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9]">
                Các tính năng nổi bật của hệ thống
              </h2>
              <p className="text-sm text-[#434655] dark:text-[#b6c2d9] mt-1">
                Thiết kế gọn nhẹ cho quy trình quét mã kiểm kho, nhập hàng và tự
                động hóa thao tác lặp lại.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartWorkspace(false)}
              className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] underline underline-offset-4 cursor-pointer"
            >
              Vào ứng dụng (vẫn hiện lại lần sau)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {FEATURE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.number}
                  className="bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl p-4 sm:p-6 shadow-[0_1px_2px_rgba(19,27,46,0.04)] flex flex-col gap-2.5 sm:gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-[#004ac6] dark:text-[#60a5fa]">
                      {item.number}
                    </span>
                    <Icon className="w-4 h-4 text-[#737686] dark:text-[#8494b2]" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#434655] dark:text-[#b6c2d9] leading-relaxed">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
