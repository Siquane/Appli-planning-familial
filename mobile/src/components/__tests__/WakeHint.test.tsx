import renderer, { act } from "react-test-renderer";
import { WakeHint } from "../WakeHint";

describe("WakeHint", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("explique le réveil après 5 s, puis rassure après 30 s", () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<WakeHint active />); });
    const shown = () => JSON.stringify(tree.toJSON());
    expect(tree.toJSON()).toBeNull();
    act(() => { jest.advanceTimersByTime(5_000); });
    expect(shown()).toContain("Passerelle se réveille");
    act(() => { jest.advanceTimersByTime(25_000); });
    expect(shown()).toContain("C'est un peu long");
    expect(shown()).not.toContain("Passerelle se réveille");
    act(() => tree.update(<WakeHint active={false} />));
    expect(tree.toJSON()).toBeNull();
  });
});
