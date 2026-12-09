# Scientific Calculator

Scientific Calculator is a standalone browser app built with plain HTML, CSS, and JavaScript. It works without external dependencies or a build step.

## Features

- Basic arithmetic with keyboard and on-screen controls
- Trigonometric and inverse trigonometric functions
- Degree and radian modes
- Logarithms (`log`, `log10`, `log2`, `ln`)
- Powers, roots, factorials, constants, and previous-answer reuse
- Extended formula support including `abs`, `exp`, `floor`, `ceil`, `round`, `sign`, hyperbolic functions, `min`, `max`, and `pow`
- Interactive function plotting with configurable x-range
- Numeric x/y axes, grid lines, negative values, discontinuity handling, and responsive desktop/mobile layouts

## Formula examples

```text
sin(x)
x^2 - 4
-abs(x) + 3
sqrt(x + 5)
2x + 3sin(x)
log10(abs(x) + 1)
```

Use explicit multiplication where needed, for example `2*x` or `3*(x+1)`. The plotter evaluates the formula when you click **Plot** or press **Enter** in a plot input.

## Run

Open `index.html` directly in a browser, or serve the repository with a static web server:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000/scientific-calculator/`.
