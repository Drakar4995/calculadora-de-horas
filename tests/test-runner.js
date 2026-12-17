/**
 * Mini ejecutor de pruebas sin librerías.
 *
 * Uso:
 *   TestRunner.describe('Grupo', () => {
 *       TestRunner.it('hace algo', () => {
 *           TestRunner.assert.equal(sumar(1, 2), 3);
 *       });
 *   });
 *   const results = TestRunner.run();
 *   TestRunner.render(results, document.getElementById('results'));
 */
(function (global) {
    'use strict';

    const suites = [];
    let currentSuite = null;

    function describe(name, defineTests) {
        currentSuite = { name, tests: [] };
        suites.push(currentSuite);
        defineTests();
        currentSuite = null;
    }

    function it(name, testFn) {
        if (!currentSuite) {
            throw new Error(`La prueba "${name}" debe estar dentro de un describe().`);
        }
        currentSuite.tests.push({ name, testFn });
    }

    function describeValue(value) {
        if (value instanceof Date) return `Date(${value.toString()})`;
        return JSON.stringify(value);
    }

    function areDeepEqual(a, b) {
        if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
        return JSON.stringify(a) === JSON.stringify(b);
    }

    const assert = {
        /** Igualdad estricta (===). */
        equal(actual, expected, message) {
            if (!Object.is(actual, expected)) {
                throw new Error(message ||
                    `Se esperaba ${describeValue(expected)} pero se obtuvo ${describeValue(actual)}`);
            }
        },

        /** Igualdad por contenido (objetos, arrays y fechas). */
        deepEqual(actual, expected, message) {
            if (!areDeepEqual(actual, expected)) {
                throw new Error(message ||
                    `Se esperaba ${describeValue(expected)} pero se obtuvo ${describeValue(actual)}`);
            }
        },

        isTrue(value, message) {
            assert.equal(value, true, message);
        },

        isFalse(value, message) {
            assert.equal(value, false, message);
        },
    };

    /** Ejecuta todas las pruebas registradas y devuelve los resultados. */
    function run() {
        return suites.map((suite) => ({
            name: suite.name,
            tests: suite.tests.map((test) => {
                try {
                    test.testFn();
                    return { name: test.name, passed: true };
                } catch (error) {
                    return { name: test.name, passed: false, error: error.message };
                }
            }),
        }));
    }

    function summarize(results) {
        const all = results.flatMap((suite) => suite.tests);
        const passed = all.filter((test) => test.passed).length;
        return { total: all.length, passed, failed: all.length - passed };
    }

    /** Pinta los resultados en un contenedor del DOM. */
    function render(results, container) {
        const summary = summarize(results);
        const fragment = document.createDocumentFragment();

        const summaryEl = document.createElement('p');
        summaryEl.className = `test-summary ${summary.failed ? 'text-danger' : 'text-success'}`;
        summaryEl.textContent = `${summary.passed} de ${summary.total} pruebas correctas` +
            (summary.failed ? ` · ${summary.failed} fallidas` : '');
        fragment.appendChild(summaryEl);

        results.forEach((suite) => {
            const section = document.createElement('section');
            section.className = 'card test-suite';

            const title = document.createElement('h2');
            title.className = 'card__title';
            title.textContent = suite.name;
            section.appendChild(title);

            const list = document.createElement('ul');
            list.className = 'test-list';

            suite.tests.forEach((test) => {
                const item = document.createElement('li');
                item.className = test.passed ? 'text-success' : 'text-danger';
                item.textContent = `${test.passed ? '✔' : '✘'} ${test.name}`;

                if (!test.passed) {
                    const detail = document.createElement('div');
                    detail.className = 'test-error';
                    detail.textContent = test.error;
                    item.appendChild(detail);
                }
                list.appendChild(item);
            });

            section.appendChild(list);
            fragment.appendChild(section);
        });

        container.replaceChildren(fragment);
    }

    global.TestRunner = { describe, it, assert, run, summarize, render };
})(window);
