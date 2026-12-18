"use client";
import { useRouter } from "next/navigation";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";

export function Uploader({ projectId, folder }: { projectId: string; folder: string }) {
  const router = useRouter();
  return (
    <FileDropzone key={folder} label="Subir archivos" maxFiles={50}
      description={folder ? `Arrastra archivos a «${folder}» o pulsa para elegir` : "Arrastra archivos aquí o pulsa para elegir"}
      dropLabel="Suelta para subir" onUpload={async ({ file }, { signal, onProgress }) => {
        if (!file?.size) throw new Error("El archivo está vacío.");
        const fd = new FormData();
        fd.set("projectId", projectId);
        fd.set("folder", folder);
        fd.set("file", file);
        const res = await fetch("/api/archivos", { method: "POST", body: fd, signal });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "No se pudo subir el archivo");
        }
        onProgress(100);
        router.refresh();
      }} />
  );
}
