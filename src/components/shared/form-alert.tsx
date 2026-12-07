import { CircleAlert, CircleCheck, Info } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

interface FormAlertProps {
  variant: "error" | "success" | "info";
  message: string;
}

const ICONS = { error: CircleAlert, success: CircleCheck, info: Info } as const;
const ALERT_VARIANTS = { error: "destructive", success: "success", info: "info" } as const;

/**
 * Mensaje de estado de un formulario o de una página. Los errores usan `role="alert"` (se
 * anuncian de inmediato); los éxitos y avisos, `role="status"`. El significado no depende
 * solo del color: cada variante tiene su icono y el texto lo explica.
 */
export function FormAlert({ variant, message }: FormAlertProps) {
  const Icon = ICONS[variant];
  return (
    <Alert variant={ALERT_VARIANTS[variant]} role={variant === "error" ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
