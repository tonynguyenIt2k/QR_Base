import { FileSpreadsheet, Keyboard, ScanLine, Upload } from 'lucide-react';
import { downloadSampleExcel } from '../utils/excel';

interface GuideViewProps {
  onTriggerFilePicker: () => void;
  onGoToRunner: () => void;
}

export function GuideView({
  onTriggerFilePicker,
  onGoToRunner,
}: GuideViewProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] p-4 sm:p-8">
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9]">
          Hướng dẫn chuẩn bị file Excel & chạy mã QR
        </h1>
        <p className="text-sm text-[#434655] dark:text-[#b6c2d9] mt-2 leading-relaxed">
          Hệ thống hỗ trợ trực tiếp định dạng{' '}
          <span className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">.xlsx</span>,{' '}
          <span className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">.xls</span> và{' '}
          <span className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">.csv</span>. Toàn bộ dữ
          liệu được xử lý ngay trên trình duyệt của bạn.
        </p>

        <div className="mt-5 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={downloadSampleExcel}
            className="inline-flex items-center justify-center gap-2 h-11 sm:h-auto px-4 py-2.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Tải file Excel mẫu (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onTriggerFilePicker}
            className="inline-flex items-center justify-center gap-2 h-11 sm:h-auto px-4 py-2.5 text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa]" />
            <span>Chọn file từ máy</span>
          </button>
          <button
            type="button"
            onClick={onGoToRunner}
            className="h-10 sm:h-auto px-3 py-2 text-xs font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:text-[#00174b] dark:hover:text-[#93c5fd] whitespace-nowrap shrink-0 cursor-pointer text-center"
          >
            Quay lại Trình chạy QR
          </button>
        </div>

        {/* Excel Format Structure */}
        <div className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-[#c3c6d7] dark:border-[#2a364f]">
          <h2 className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9]">
            01. Cấu trúc cột Excel khuyến nghị
          </h2>
          <p className="text-sm text-[#434655] dark:text-[#b6c2d9] mt-1">
            Bạn chỉ cần tối thiểu 2 cột{' '}
            <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Mã sản phẩm</strong> và{' '}
            <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Số lượng</strong>. Khi tải file
            lên, ứng dụng sẽ tự nhận diện tên cột hoặc cho phép bạn chọn lại từng
            cột.
          </p>

          <div className="mt-4 border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl overflow-x-auto table-scroll">
            <table className="w-full min-w-[440px] text-sm text-left">
              <thead className="bg-[#f2f3ff] dark:bg-[#172033] border-b border-[#c3c6d7] dark:border-[#2a364f] text-xs font-semibold text-[#434655] dark:text-[#b6c2d9]">
                <tr>
                  <th className="py-2.5 px-3.5 sm:px-4 whitespace-nowrap">Cột A: Mã sản phẩm</th>
                  <th className="py-2.5 px-3.5 sm:px-4 text-right whitespace-nowrap">Cột B: Số lượng</th>
                  <th className="py-2.5 px-3.5 sm:px-4 whitespace-nowrap">Cột C: Tên sản phẩm (tùy chọn)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c3c6d7]/60 dark:divide-[#1f2a40] font-mono text-xs">
                <tr>
                  <td className="py-2.5 px-4 text-[#131b2e] dark:text-[#f1f5f9] font-semibold">
                    SP-2026-001
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-[#131b2e] dark:text-[#f1f5f9]">
                    3
                  </td>
                  <td className="py-2.5 px-4 font-sans text-[#434655] dark:text-[#b6c2d9]">
                    Cáp sạc USB-C 100W
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#131b2e] dark:text-[#f1f5f9] font-semibold">
                    SP-2026-002
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-[#131b2e] dark:text-[#f1f5f9]">
                    5
                  </td>
                  <td className="py-2.5 px-4 font-sans text-[#434655] dark:text-[#b6c2d9]">
                    Củ sạc nhanh GaN 65W
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#131b2e] dark:text-[#f1f5f9] font-semibold">
                    SP-2026-003
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-[#131b2e] dark:text-[#f1f5f9]">
                    2
                  </td>
                  <td className="py-2.5 px-4 font-sans text-[#434655] dark:text-[#b6c2d9]">
                    Hub chuyển đổi 7 trong 1
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Step & Scanner Tips */}
        <div className="mt-8 pt-6 border-t border-[#c3c6d7] dark:border-[#2a364f] grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center gap-2 text-[#131b2e] dark:text-[#f1f5f9] font-display font-bold text-sm">
              <ScanLine className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa]" />
              <h3>02. Giải thích các chế độ bước nhảy</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm text-[#434655] dark:text-[#b6c2d9] leading-relaxed">
              <li>
                <strong className="text-[#131b2e] dark:text-[#f1f5f9]">
                  Bước nhảy dòng (+1, +2, +5...):
                </strong>{' '}
                Số dòng sản phẩm sẽ nhảy qua mỗi lần kết thúc một mã. Mặc định
                là +1 để chạy lần lượt từng dòng.
              </li>
              <li>
                <strong className="text-[#131b2e] dark:text-[#f1f5f9]">
                  Lặp theo số lượng & Bước nhảy SL:
                </strong>{' '}
                Khi bật, sản phẩm có số lượng 10 sẽ được chạy lặp lại đủ 10 đơn
                vị (nếu bước nhảy SL = 1) hoặc 5 nhịp (nếu bước nhảy SL = 2).
              </li>
              <li>
                <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Nháy trắng tách lượt:</strong>{' '}
                Chèn khoảng trắng 150ms–300ms giữa hai lần hiển thị giống nhau
                để máy quét cầm tay không bỏ sót lượt quét trùng mã.
              </li>
            </ul>
          </div>

          <div>
            <div className="flex items-center gap-2 text-[#131b2e] dark:text-[#f1f5f9] font-display font-bold text-sm">
              <Keyboard className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa]" />
              <h3>03. Phím tắt điều khiển nhanh</h3>
            </div>
            <div className="mt-3 divide-y divide-[#c3c6d7]/60 dark:divide-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl text-sm overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-[#434655] dark:text-[#b6c2d9]">Chạy / Tạm dừng tự động</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded text-[#131b2e] dark:text-[#f1f5f9] shrink-0">
                  Space
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-[#434655] dark:text-[#b6c2d9]">Chuyển bước trước / kế tiếp</span>
                <span className="flex items-center gap-1 shrink-0">
                  <kbd className="px-2 py-0.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded text-[#131b2e] dark:text-[#f1f5f9]">
                    ←
                  </kbd>
                  <kbd className="px-2 py-0.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded text-[#131b2e] dark:text-[#f1f5f9]">
                    →
                  </kbd>
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-[#434655] dark:text-[#b6c2d9]">Chạy lại từ sản phẩm đầu tiên</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded text-[#131b2e] dark:text-[#f1f5f9] shrink-0">
                  R
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-[#434655] dark:text-[#b6c2d9]">Bật / Tắt chế độ toàn màn hình</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded text-[#131b2e] dark:text-[#f1f5f9] shrink-0">
                  F / Esc
                </kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
