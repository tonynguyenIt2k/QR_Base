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
      <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Hướng dẫn chuẩn bị file Excel & chạy mã QR
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Hệ thống hỗ trợ trực tiếp định dạng <span className="font-mono">.xlsx</span>,{' '}
          <span className="font-mono">.xls</span> và <span className="font-mono">.csv</span>.
          Toàn bộ dữ liệu được xử lý ngay trên trình duyệt của bạn, không tải lên máy chủ ngoài.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={downloadSampleExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Tải file Excel mẫu (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onTriggerFilePicker}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Chọn file từ máy</span>
          </button>
          <button
            type="button"
            onClick={onGoToRunner}
            className="px-4 py-2.5 text-sm font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            Quay lại Trình chạy QR
          </button>
        </div>

        {/* Excel Format Structure */}
        <div className="mt-8 pt-6 border-t border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            01. Cấu trúc cột Excel khuyến nghị
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Bạn chỉ cần tối thiểu 2 cột <strong>Mã sản phẩm</strong> và <strong>Số lượng</strong>.
            Khi tải file lên, ứng dụng sẽ tự nhận diện tên cột hoặc cho phép bạn chọn lại từng cột.
          </p>

          <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Cột A: Mã sản phẩm</th>
                  <th className="py-2.5 px-4 text-right">Cột B: Số lượng</th>
                  <th className="py-2.5 px-4">Cột C: Tên sản phẩm (tùy chọn)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-xs">
                <tr>
                  <td className="py-2.5 px-4 text-slate-900 font-medium">SP-2026-001</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-900">3</td>
                  <td className="py-2.5 px-4 font-sans text-slate-600">Cáp sạc USB-C 100W</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-900 font-medium">SP-2026-002</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-900">5</td>
                  <td className="py-2.5 px-4 font-sans text-slate-600">Củ sạc nhanh GaN 65W</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-900 font-medium">SP-2026-003</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-900">2</td>
                  <td className="py-2.5 px-4 font-sans text-slate-600">Hub chuyển đổi 7 trong 1</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Step & Scanner Tips */}
        <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <ScanLine className="w-4 h-4 text-blue-700" />
              <h3>02. Giải thích các chế độ bước nhảy</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600 leading-relaxed">
              <li>
                <strong className="text-slate-900">Bước nhảy dòng (+1, +2, +5...):</strong> Số dòng
                sản phẩm sẽ nhảy qua mỗi lần kết thúc một mã. Mặc định là +1 để chạy lần lượt từng dòng.
              </li>
              <li>
                <strong className="text-slate-900">Lặp theo số lượng & Bước nhảy SL:</strong> Khi
                bật, sản phẩm có số lượng 10 sẽ được chạy lặp lại đủ 10 đơn vị (nếu bước nhảy SL = 1)
                hoặc 5 nhịp (nếu bước nhảy SL = 2).
              </li>
              <li>
                <strong className="text-slate-900">Nháy trắng tách lượt:</strong> Chèn khoảng trắng
                150ms–300ms giữa hai lần hiển thị giống nhau để máy quét cầm tay không bỏ sót lượt quét trùng mã.
              </li>
            </ul>
          </div>

          <div>
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <Keyboard className="w-4 h-4 text-blue-700" />
              <h3>03. Phím tắt điều khiển nhanh</h3>
            </div>
            <div className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-lg text-sm">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-slate-600">Chạy / Tạm dừng tự động</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded text-slate-800">
                  Space
                </kbd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-slate-600">Chuyển bước trước / kế tiếp</span>
                <span className="flex items-center gap-1">
                  <kbd className="px-2 py-0.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded text-slate-800">
                    ←
                  </kbd>
                  <kbd className="px-2 py-0.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded text-slate-800">
                    →
                  </kbd>
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-slate-600">Chạy lại từ sản phẩm đầu tiên</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded text-slate-800">
                  R
                </kbd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-slate-600">Bật / Tắt chế độ toàn màn hình</span>
                <kbd className="px-2 py-0.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded text-slate-800">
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
