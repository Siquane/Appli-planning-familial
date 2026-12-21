-- Nouvelle catégorie « Sport » (suspendue d'office pendant les vacances).
-- Les tâches « Loisirs » dont le nom parle d'un sport y passent une fois.
UPDATE "Task" SET "category" = 'Sport'
WHERE "category" = 'Loisirs'
  AND "title" ~* '\m(sports?|sportif|sportive|foot|football|futsal|judo|karat[eé]|taekwondo|boxe|escrime|piscine|natation|nage|aquagym|danse|ballet|tennis|ping[- ]?pong|badminton|squash|padel|basket|basketball|handball|hand-ball|rugby|volley|volleyball|gym|gymnase|gymnastique|athl[eé]tisme|escalade|[eé]quitation|poney|cheval|v[eé]lo|vtt|cyclisme|roller|skate|ski|patinage|hockey|yoga|pilates|muscu|musculation|fitness|zumba|running|jogging|course à pied|golf|baseball|surf|voile|cano[eë]|kayak|aviron|arts martiaux|aikido|a[iï]kido|krav|lutte|trampoline|cirque)\M';
