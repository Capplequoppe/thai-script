import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { Layout } from "./components/layout/Layout";
import { AppProvider } from "./context/AppContext";
import { CatchUpPage } from "./pages/CatchUpPage";
import { ConversationPracticePage } from "./pages/ConversationPracticePage";
import { Dashboard } from "./pages/Dashboard";
import { DictionaryPage } from "./pages/DictionaryPage";
import { DrillPage } from "./pages/DrillPage";
import { GamePage } from "./pages/GamePage";
import { GrammarPage } from "./pages/GrammarPage";
import { LearnedItemsPage } from "./pages/LearnedItemsPage";
import { LearnPage } from "./pages/LearnPage";
import { LessonPage } from "./pages/LessonPage";
import { MemoryPalacePage } from "./pages/MemoryPalacePage";
import { OrientationPage } from "./pages/OrientationPage";
import { ProgressPage } from "./pages/ProgressPage";
import { RecoveryPage } from "./pages/RecoveryPage";
import { ReviewPage } from "./pages/ReviewPage";
import { SentencePage } from "./pages/SentencePage";
import { SettingsPage } from "./pages/SettingsPage";
import { StageItemsPage } from "./pages/StageItemsPage";
import { VideoLibraryPage } from "./pages/VideoLibraryPage";
import { VocabularyPage } from "./pages/VocabularyPage";

/**
 * The deck studio, in development builds only.
 *
 * `lazy` rather than a plain import, and guarded by `import.meta.env.DEV`, so
 * the page and everything it pulls in are tree-shaken out of a production
 * bundle entirely. It writes to the repository through a local server that has
 * no authentication; shipping it would be shipping an open editor.
 */
const StudioPage = import.meta.env.DEV
	? lazy(() => import("./pages/StudioPage"))
	: null;

export function App() {
	return (
		<AppProvider>
			<HashRouter>
				<Routes>
					<Route element={<Layout />}>
						<Route path="/" element={<Dashboard />} />
						<Route path="/lesson/:lessonNumber" element={<LessonPage />} />
						<Route path="/catch-up/:lessonNumber" element={<CatchUpPage />} />
						<Route path="/review" element={<ReviewPage />} />
						<Route path="/game" element={<GamePage />} />
						<Route path="/learn" element={<LearnPage />} />
						<Route path="/orientation" element={<OrientationPage />} />
						{StudioPage && (
							<Route
								path="/studio"
								element={
									<Suspense fallback={<p className="p-4">loading studio…</p>}>
										<StudioPage />
									</Suspense>
								}
							/>
						)}
						<Route path="/items" element={<LearnedItemsPage />} />
						<Route path="/progress" element={<ProgressPage />} />
						<Route path="/progress/:stage" element={<StageItemsPage />} />
						<Route path="/settings" element={<SettingsPage />} />
						<Route path="/recovery" element={<RecoveryPage />} />
						<Route path="/videos" element={<VideoLibraryPage />} />
						<Route path="/drill" element={<DrillPage />} />
						<Route path="/vocabulary" element={<VocabularyPage />} />
						<Route path="/grammar" element={<GrammarPage />} />
						<Route path="/sentences" element={<SentencePage />} />
						{/* Reached as `#/conversation` in production — every route
						    here lives under the `HashRouter` above. */}
						<Route
							path="/conversation"
							element={<ConversationPracticePage />}
						/>
						{/* Vocabulary browsing merged into the Dictionary page — it
						    shows learned words under its "Learned" scope. */}
						<Route
							path="/vocab"
							element={<Navigate to="/dictionary" replace />}
						/>
						<Route path="/dictionary" element={<DictionaryPage />} />
						<Route path="/palace" element={<MemoryPalacePage />} />
						<Route path="*" element={<Navigate to="/" replace />} />
					</Route>
				</Routes>
			</HashRouter>
		</AppProvider>
	);
}
