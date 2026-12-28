import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * « Tirer pour actualiser » : recharge tout ce que l'écran affiche (pas
 * seulement sa liste principale). Le rond ne tourne que pour ce geste, pas
 * pendant les mises à jour en arrière-plan.
 */
export function useRefresh() {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    void qc.refetchQueries({ type: "active" }).finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
