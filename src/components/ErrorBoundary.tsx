import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage =
      'Đã xảy ra sự cố khi đồng bộ hoặc hiển thị dữ liệu. Vui lòng thử tải lại.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          displayMessage =
            'Không đủ quyền truy cập Firebase Firestore. Vui lòng kiểm tra tài khoản đăng nhập hoặc thử lại.';
        } else {
          displayMessage = `Lỗi đồng bộ Firebase: ${parsed.error}`;
        }
      }
    } catch {
      if (error.message) {
        displayMessage = error.message;
      }
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#ba1a1a] dark:text-[#f87171] shrink-0 mt-0.5" />
              <div>
                <h1 className="text-base font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Có lỗi xảy ra trong QRBatch
                </h1>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-1 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded-lg hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Tải lại ứng dụng</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
