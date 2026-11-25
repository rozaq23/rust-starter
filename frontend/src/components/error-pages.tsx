import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function DefaultNotFound() {
	return (
		<div className="flex flex-col items-center justify-center flex-1 w-full min-h-[100vh] bg-background text-foreground p-4">
			<h1 className="text-6xl font-bold mb-4">404</h1>
			<h2 className="text-2xl font-semibold mb-2">Halaman Tidak Ditemukan</h2>
			<p className="text-muted-foreground mb-8 text-center max-w-md">
				Maaf, halaman yang Anda cari tidak ada atau telah dipindahkan.
			</p>
			<Button size="lg" asChild>
				<Link to="/">Kembali ke Beranda</Link>
			</Button>
		</div>
	);
}

export function DefaultError({ error }: { error?: any }) {
	return (
		<div className="flex flex-col items-center justify-center flex-1 w-full min-h-[100vh] bg-background text-foreground p-4">
			<h1 className="text-6xl font-bold mb-4">Oops!</h1>
			<h2 className="text-2xl font-semibold mb-2">Terjadi Kesalahan</h2>
			<p className="text-muted-foreground mb-8 text-center max-w-md">
				{error?.message || "Terjadi kesalahan internal pada server. Silakan coba lagi nanti."}
			</p>
			<Button size="lg" onClick={() => window.location.reload()}>
				Muat Ulang Halaman
			</Button>
		</div>
	);
}
