import { ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState } from "react";
import Cropper from "react-easy-crop";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";

import type { Area } from "react-easy-crop";

/** Draws the chosen area onto a canvas no larger than `maxSide` on its long edge. */
export async function cropImage(src: string, area: Area, maxSide: number) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  canvas
    .getContext("2d")
    ?.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Pan-and-zoom crop step; remount with `key={src}` so each picture starts uncropped. */
export function ImageCropDialog({
  src,
  title,
  aspect,
  round = false,
  minZoom = 1,
  onCancel,
  onConfirm,
}: {
  src: string | null;
  title: string;
  aspect: number;
  round?: boolean;
  /** Below 1 lets the user add empty margin around the image. */
  minZoom?: number;
  onCancel: () => void;
  onConfirm: (area: Area) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const area = useRef<Area | null>(null);

  return (
    <Dialog open={src !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Geser gambar untuk mengatur posisi, lalu atur perbesaran.
          </DialogDescription>
        </DialogHeader>
        <div className="relative h-72 overflow-hidden rounded-md bg-muted sm:h-80">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              cropShape={round ? "round" : "rect"}
              minZoom={minZoom}
              restrictPosition={minZoom >= 1}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => {
                area.current = pixels;
              }}
            />
          )}
        </div>
        <div className="flex items-center gap-3">
          <ZoomOut className="size-4 shrink-0 text-muted-foreground" />
          <Slider
            min={minZoom}
            max={4}
            step={0.05}
            value={[zoom]}
            onValueChange={([z]) => setZoom(z ?? 1)}
            aria-label="Perbesaran"
          />
          <ZoomIn className="size-4 shrink-0 text-muted-foreground" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Batal
          </Button>
          <Button onClick={() => area.current && onConfirm(area.current)}>Gunakan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
