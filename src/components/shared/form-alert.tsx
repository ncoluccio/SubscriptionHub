import { CircleAlert, CircleCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

interface FormAlertProps {
  variant: "error" | "success" | "info";
  message: string;
}

/**
 * Mensaje de estado de un formulario. Los errores usan `role="alert"` (se anuncian
 * de inmediato); los éxitos y avisos, `role="status"`.
 */
export function FormAlert({ variant, message }: FormAlertProps) {
  const isError = variant === "error";
  const Icon = isError ? CircleAlert : CircleCheck;
  return (
    <Alert variant={isError ? "destructive" : "default"} role={isError ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <AlertDescription className={isError ? undefined : "text-foreground"}>{message}</AlertDescription>
    </Alert>
  );
}
