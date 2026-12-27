import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

interface ToastProps {
  message: string;
  tone: "info" | "success" | "error";
  onDismiss(): void;
}

export function Toast({ message, tone, onDismiss }: ToastProps) {
  const Icon =
    tone === "success" ? CheckCircle2 : tone === "error" ? AlertTriangle : Info;
  return (
    <div className={`toast ${tone}`} role="status">
      <Icon size={17} />
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="关闭提示">
        <X size={14} />
      </button>
    </div>
  );
}
