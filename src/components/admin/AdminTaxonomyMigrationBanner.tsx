import { useState } from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import migration003Sql from '../../../supabase/migrations/003_taxonomy_3tier_and_place_sync.sql?raw';

interface AdminTaxonomyMigrationBannerProps {
  schemaMissing: boolean;
  onReload?: () => void;
}

export function AdminTaxonomyMigrationBanner({
  schemaMissing,
  onReload,
}: AdminTaxonomyMigrationBannerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(migration003Sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = migration003Sql;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">
            {schemaMissing
              ? 'Supabase chưa chạy migration 003 (Danh mục 2 tầng)'
              : 'Chưa có danh mục con (Lẩu, Nướng / BBQ, Buffet, Trà sữa...)'}
          </p>
          <p className="text-amber-900/90 leading-relaxed">
            {schemaMissing
              ? 'Cột parent_id chưa tồn tại nên hệ thống tạm chỉ hiển thị các mục lớn cũ (như Ăn uống). Sao chép SQL bên dưới, dán vào Supabase → SQL Editor → Run (1 lần duy nhất), sau đó bấm Tải lại.'
              : 'Bạn đã có cột danh mục 2 tầng nhưng chưa chạy dữ liệu mẫu hoặc chưa tạo danh mục con. Sao chép SQL bên dưới và chạy trong Supabase → SQL Editor để bổ sung đủ 27 danh mục con khớp 100% với giao diện người dùng.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-6">
        <button
          type="button"
          onClick={() => void handleCopySql()}
          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Đã chép SQL migration 003' : 'Sao chép SQL migration 003'}</span>
        </button>
        {onReload && (
          <button
            type="button"
            onClick={onReload}
            className="h-8 px-3 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold transition-colors"
          >
            Tải lại danh mục
          </button>
        )}
      </div>
    </div>
  );
}
