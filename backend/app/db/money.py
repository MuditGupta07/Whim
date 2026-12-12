from decimal import Decimal


def to_minor_units(amount: Decimal | int) -> int:
    """Convert a non-negative rupee amount (Decimal or int) to integer paise."""
    # bool subclasses int in Python, so check bool explicitly first.
    if isinstance(amount, bool) or not isinstance(amount, Decimal | int):
        raise TypeError("amount must be a Decimal or int, not bool or float")

    if isinstance(amount, Decimal):
        if not amount.is_finite():
            raise ValueError("amount must be finite")
        decimal_amount = amount
    else:
        decimal_amount = Decimal(amount)

    if decimal_amount < 0:
        raise ValueError("amount must be non-negative")

    scaled = decimal_amount * Decimal(100)
    if scaled % 1 != 0:
        raise ValueError("amount cannot have more than two decimal places")

    return int(scaled)


def from_minor_units(paise: int) -> Decimal:
    """Convert non-negative integer paise to a two-decimal-place Decimal rupee amount."""
    if isinstance(paise, bool) or not isinstance(paise, int):
        raise TypeError("paise must be an int, not bool")

    if paise < 0:
        raise ValueError("paise must be non-negative")

    return (Decimal(paise) / Decimal(100)).quantize(Decimal("0.01"))
