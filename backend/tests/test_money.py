from decimal import Decimal

import pytest

from app.db.money import from_minor_units, to_minor_units


@pytest.mark.parametrize(
    ("amount", "expected_paise"),
    [
        (Decimal(0), 0),
        (Decimal("0.00"), 0),
        (0, 0),
        (Decimal(500), 50000),
        (500, 50000),
        (Decimal("499.50"), 49950),
        (Decimal("49.99"), 4999),
        (Decimal("2.30"), 230),
        (Decimal("19.99"), 1999),
        (Decimal("0.10") + Decimal("0.20"), 30),
        (Decimal("10.500"), 1050),
        (Decimal("0.000"), 0),
    ],
)
def test_to_minor_units_valid_amounts(amount: Decimal | int, expected_paise: int) -> None:
    result = to_minor_units(amount)
    assert isinstance(result, int)
    assert not isinstance(result, bool)
    assert result == expected_paise


@pytest.mark.parametrize("invalid_input", [499.50, True, False, "499.50", None])
def test_to_minor_units_rejects_invalid_types(invalid_input: object) -> None:
    with pytest.raises(TypeError):
        to_minor_units(invalid_input)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    "invalid_amount",
    [
        Decimal("-1.00"),
        -5,
        Decimal("10.501"),
        Decimal("10.999"),
        Decimal("NaN"),
        Decimal("Infinity"),
        Decimal("-Infinity"),
    ],
)
def test_to_minor_units_rejects_invalid_values(invalid_amount: Decimal | int) -> None:
    with pytest.raises(ValueError):
        to_minor_units(invalid_amount)


@pytest.mark.parametrize(
    ("paise", "expected"),
    [
        (0, Decimal("0.00")),
        (5, Decimal("0.05")),
        (230, Decimal("2.30")),
        (49950, Decimal("499.50")),
        (50000, Decimal("500.00")),
    ],
)
def test_from_minor_units_valid_paise(paise: int, expected: Decimal) -> None:
    result = from_minor_units(paise)
    assert isinstance(result, Decimal)
    assert result == expected
    assert str(result) == str(expected)


def test_from_minor_units_rejects_negative() -> None:
    with pytest.raises(ValueError):
        from_minor_units(-1)


@pytest.mark.parametrize("invalid_input", [499.5, "500", None, True])
def test_from_minor_units_rejects_invalid_types(invalid_input: object) -> None:
    with pytest.raises(TypeError):
        from_minor_units(invalid_input)  # type: ignore[arg-type]


@pytest.mark.parametrize("amount", [Decimal("499.50"), Decimal("2.30")])
def test_round_trip_decimal_to_minor_units_and_back(amount: Decimal) -> None:
    result = from_minor_units(to_minor_units(amount))
    assert result == amount
    assert str(result) == str(amount)


@pytest.mark.parametrize("paise", [49950, 0])
def test_round_trip_minor_units_to_decimal_and_back(paise: int) -> None:
    assert to_minor_units(from_minor_units(paise)) == paise