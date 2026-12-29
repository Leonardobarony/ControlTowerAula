import { Badge } from '@databricks/appkit-ui/react';
import { SITUACAO } from '@/lib/lista';

/** Dourado cheio para quem parou, só o contorno para quem reduziu. O texto diz o mesmo que a cor. */
export function Situacao({ situacao }: { situacao: string }) {
  return (
    <Badge
      variant="outline"
      className={`min-w-16 rounded-md ${
        situacao === 'parou'
          ? 'border-destaque bg-destaque font-semibold text-background'
          : 'border-destaque/50 text-destaque'
      }`}
    >
      {SITUACAO[situacao] ?? situacao}
    </Badge>
  );
}
