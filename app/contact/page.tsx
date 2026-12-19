import Link from "next/link";
import "./contact.css";
export default function Home() {
  return (
    <div className="contact">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/contact"
            className="text-xl font-bold tracking-tight text-slate-900 transition-colors duration-200 hover:text-indigo-600"
          >
            MunnaBhai
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <section className="motion-safe:animate-[fade-in-up_500ms_ease-out_both] w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-10">
          <div className="mb-8">
            <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-indigo-600">
              Get in touch
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Send us a message
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Have a question or feedback? Fill out the form and we’ll get back
              to you soon.
            </p>
          </div>

          <form className="space-y-5">
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Full name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                placeholder="Jane Smith"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                placeholder="jane@example.com"
              />
            </div>

            <div>
              <label
                htmlFor="message"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Message
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                required
                className="w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                placeholder="How can we help?"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-indigo-700 active:translate-y-0 focus:outline-none focus:ring-4 focus:ring-indigo-200"
            >
              Send message
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
