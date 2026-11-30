import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { itemsText, parentOf } from "./media-details";
import { FolderTree } from "./media-tree";

export type Picker = { mode: "move" | "copy"; paths: string[] };

/** "Pindahkan ke…" / "Salin ke…": choose the folder the items go to. */
export function FolderPicker({
  picker,
  folders,
  current,
  onClose,
  onPick,
}: {
  picker: Picker | null;
  folders: string[];
  current: string;
  onClose: () => void;
  onPick: (target: string) => void;
}) {
  return (
    <Dialog open={picker !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {picker && <PickerBody picker={picker} folders={folders} current={current} onClose={onClose} onPick={onPick} />}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({
  picker,
  folders,
  current,
  onClose,
  onPick,
}: {
  picker: Picker;
  folders: string[];
  current: string;
  onClose: () => void;
  onPick: (target: string) => void;
}) {
  const [target, setTarget] = useState(current);
  const move = picker.mode === "move";
  const intoItself = picker.paths.some((p) => target === p || target.startsWith(`${p}/`));
  const alreadyThere = move && picker.paths.every((p) => parentOf(p) === target);
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {move ? "Pindahkan" : "Salin"} {itemsText(picker.paths)} ke…
        </DialogTitle>
        <DialogDescription>Pilih folder tujuan.</DialogDescription>
      </DialogHeader>
      <div className="max-h-[50svh] overflow-y-auto rounded-md border">
        <FolderTree folders={folders} current={target} onOpen={setTarget} />
      </div>
      {intoItself && (
        <p className="text-sm text-destructive">Folder tidak bisa {move ? "dipindah" : "disalin"} ke dalam dirinya sendiri.</p>
      )}
      {alreadyThere && <p className="text-sm text-muted-foreground">Semua item sudah ada di folder ini.</p>}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button disabled={intoItself || alreadyThere} onClick={() => onPick(target)}>
          {move ? "Pindahkan ke sini" : "Salin ke sini"}
        </Button>
      </DialogFooter>
    </>
  );
}
