import express from "express";
import { z } from "zod";
import cors from "cors";
import compression from "compression";
import { env } from "./env";
import { authRouter } from "./routes/auth";
import { familyActivity } from "./lib/familyAlerts";
import { membersRouter } from "./routes/members";
import { tasksRouter } from "./routes/tasks";
import { constraintsRouter } from "./routes/constraints";
import { notificationsRouter } from "./routes/notifications";
import { shareRouter } from "./routes/share";
import { calendarRouter } from "./routes/calendar";
import { recipesRouter } from "./routes/recipes";
import { mealsRouter } from "./routes/meals";
import { outingsRouter } from "./routes/outings";
import { shoppingRouter } from "./routes/shopping";
import { documentsRouter } from "./routes/documents";
import { expensesRouter } from "./routes/expenses";
import { splitsRouter } from "./routes/splits";
import { splitsPublicRouter } from "./routes/splitsPublic";
import { pridePublicRouter } from "./routes/pridePublic";
import { birthdaysRouter } from "./routes/birthdays";
import { expenseCategoriesRouter } from "./routes/expenseCategories";
import { categoryBudgetsRouter } from "./routes/categoryBudgets";
import { statementsRouter } from "./routes/statements";
import { familyRouter } from "./routes/family";
import { schoolHolidaysRouter } from "./routes/schoolHolidays";
import { starsRouter } from "./routes/stars";
import { pocketMoneyRouter } from "./routes/pocketMoney";
import { notesRouter } from "./routes/notes";
import { recurringExpensesRouter } from "./routes/recurringExpenses";
import { savingsGoalsRouter } from "./routes/savingsGoals";
import { planRouter } from "./routes/plan";
import { billingRouter } from "./routes/billing";
import { cervelleRouter } from "./routes/cervelle";
import { maybeNotifyHolidays } from "./routes/cervelleHolidays";
import { cervelleBody } from "./middleware/cervelleBody";
import { grantLifetimePremium } from "./lib/lifetimePremium";

// Messages de vérification en français quand une route n'en donne pas.
z.config(z.locales.fr());

export const app = express();
// Render terminates HTTPS in front of the app: trust that one hop so
// req.ip (used by the auth rate limits) is the real client address.
app.set("trust proxy", 1);
app.use(cors());
// Gzip JSON answers: revisions, quizzes and plans are text that shrinks well on mobile data.
app.use(compression());
// Cervelle receives course photos in the request body (base64): its own,
// larger limit for identified callers only, mounted before the global 100 kB
// JSON parser.
// « C'est les vacances ! » : vérifié au fil des visites (pas de minuteur sur l'hébergement gratuit).
app.use((_req, _res, next) => {
  maybeNotifyHolidays();
  next();
});
app.use("/cervelle", cervelleBody, cervelleRouter);
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/auth", authRouter);
app.use("/members", membersRouter);
app.use("/tasks", familyActivity("planning", ["/auto-slot"]), tasksRouter);
app.use("/constraints", constraintsRouter);
app.use("/notifications", notificationsRouter);
app.use("/share", shareRouter);
app.use("/calendar", calendarRouter);
app.use("/recipes", familyActivity("recettes", ["/import"]), recipesRouter);
app.use("/meals", familyActivity("menu", ["/generate"]), mealsRouter);
app.use("/shopping", familyActivity("courses"), shoppingRouter);
app.use("/outings", outingsRouter);
app.use("/birthdays", birthdaysRouter);
app.use("/documents", documentsRouter);
app.use("/splits", splitsRouter);
app.use("/s", splitsPublicRouter);
app.use("/f", pridePublicRouter);
app.use("/expenses", expensesRouter);
app.use("/expense-categories", expenseCategoriesRouter);
app.use("/category-budgets", categoryBudgetsRouter);
app.use("/recurring-expenses", recurringExpensesRouter);
app.use("/savings-goals", savingsGoalsRouter);
app.use("/statements", statementsRouter);
app.use("/family", familyRouter);
app.use("/school-holidays", schoolHolidaysRouter);
app.use("/stars", starsRouter);
app.use("/pocket-money", pocketMoneyRouter);
app.use("/notes", notesRouter);
app.use("/plan", planRouter);
app.use("/billing", billingRouter);

app.use((req, res) => res.status(404).json({ error: "Cette fonction n'est pas disponible. Mets l'appli à jour." }));
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // Erreurs de lecture du corps (trop gros, JSON illisible) : la faute de la demande, pas du serveur.
  const status = typeof (err as { status?: unknown })?.status === "number" ? (err as { status: number }).status : 500;
  if (status === 413) return res.status(413).json({ error: "Envoi trop volumineux." });
  if (status >= 400 && status < 500) return res.status(status).json({ error: "Une information n'est pas valable. Vérifie ce que tu as saisi et réessaie." });
  console.error(err);
  res.status(500).json({ error: "Le serveur rencontre un souci. Réessaie dans un instant." });
});

if (require.main === module) {
  app.listen(env.port, () => {
    console.log(`Passerelle API listening on :${env.port}`);
    maybeNotifyHolidays();
  });
  grantLifetimePremium()
    .then((n) => n > 0 && console.log(`Premium à vie : ${n} compte(s)`))
    .catch((e) => console.error("Premium à vie non appliqué", e));
}
