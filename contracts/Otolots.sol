// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Otolots
 * @notice P2P otopark paylaşım protokolü — Monad Testnet
 *
 * Proof-of-Location (PoL) → HOST tarafında, kayıt anında
 * ─────────────────────────────────────────────────────────
 * Host, slot'u haritada çizer → slotLat/slotLng elde eder.
 * Buton'a basıldığında cihaz GPS'i → hostLat/hostLng gelir.
 * Kontrat |slotLat - hostLat| ve |slotLng - hostLng| farkını
 * 500m toleransıyla karşılaştırır.
 *
 * Çoklu Agent Desteği (Autonomous Roadside Agents)
 * ─────────────────────────────────────────────────────────
 * tx.origin kontrolü yok. msg.sender bir EOA veya Contract olabilir.
 * Bu sayede otonom botlar kendi aralarında registerSpot ve reserveSpot
 * çağrıları yapabilir (Contract-to-Contract tamamen desteklenir).
 */
contract Otolots {

    int256 public constant MAX_LAT_DIFF = 450450;
    int256 public constant MAX_LNG_DIFF = 602400;

    struct ParkingSpot {
        uint256 id;
        address payable provider;
        uint256 pricePerMinute;
        bool    isActive;
        int256  lat;
        int256  lng;
    }

    struct Reservation {
        address driver;
        uint256 startTime;
        uint256 endTime;
        uint256 depositAmount;
        bool    isOccupied;
    }

    uint256 public spotCounter;
    mapping(uint256 => ParkingSpot) public parkingSpots;
    mapping(uint256 => Reservation) public activeReservations;

    event SpotRegistered(uint256 indexed spotId, address indexed provider, uint256 pricePerMinute, int256 lat, int256 lng);
    event SpotReserved(uint256 indexed spotId, address indexed driver, uint256 endTime, uint256 deposit);
    event CheckedOutClean(uint256 indexed spotId, address indexed driver, uint256 refundedDeposit);
    event CheckedOutWithPenalty(uint256 indexed spotId, address indexed driver, uint256 penaltyPaid, uint256 refundedLeft);

    function registerSpot(uint256 _pricePerMinute, int256 _slotLat, int256 _slotLng, int256 _hostLat, int256 _hostLng) external {
        require(_pricePerMinute > 0, "Price must be > 0");

        int256 latDiff = _slotLat - _hostLat;
        if (latDiff < 0) latDiff = -latDiff;

        int256 lngDiff = _slotLng - _hostLng;
        if (lngDiff < 0) lngDiff = -lngDiff;

        require(latDiff <= MAX_LAT_DIFF && lngDiff <= MAX_LNG_DIFF, "Host must be physically near the spot to register");

        spotCounter++;
        parkingSpots[spotCounter] = ParkingSpot({
            id: spotCounter,
            provider: payable(msg.sender),
            pricePerMinute: _pricePerMinute,
            isActive: true,
            lat: _slotLat,
            lng: _slotLng
        });
        emit SpotRegistered(spotCounter, msg.sender, _pricePerMinute, _slotLat, _slotLng);
    }

    function reserveSpot(uint256 _spotId, uint256 _durationMinutes, address _targetDriver) external payable {
        ParkingSpot storage spot = parkingSpots[_spotId];
        require(spot.isActive, "Spot not active");
        require(!activeReservations[_spotId].isOccupied, "Already occupied");
        require(_durationMinutes > 0, "Duration must be > 0");

        uint256 rent = spot.pricePerMinute * _durationMinutes;
        uint256 deposit = rent;
        uint256 total = rent + deposit;
        require(msg.value >= total, "Insufficient payment");

        (bool success, ) = spot.provider.call{value: rent}("");
        require(success, "Transfer failed");

        activeReservations[_spotId] = Reservation({
            driver: _targetDriver,
            startTime: block.timestamp,
            endTime: block.timestamp + (_durationMinutes * 60),
            depositAmount: deposit,
            isOccupied: true
        });

        emit SpotReserved(_spotId, _targetDriver, block.timestamp + (_durationMinutes * 60), deposit);
    }

    function checkOut(uint256 _spotId) external {
        Reservation storage res = activeReservations[_spotId];
        require(res.isOccupied, "No active reservation");
        require(res.driver == msg.sender, "Not your reservation");

        ParkingSpot storage spot = parkingSpots[_spotId];

        uint256 deposit = res.depositAmount;
        bool late = block.timestamp > res.endTime;

        res.isOccupied = false;
        res.depositAmount = 0;

        if (!late) {
            (bool success, ) = payable(msg.sender).call{value: deposit}("");
            require(success, "Transfer failed");
            emit CheckedOutClean(_spotId, msg.sender, deposit);
        } else {
            uint256 penalty = deposit / 2;
            uint256 refund = deposit - penalty;
            
            (bool pSuccess, ) = spot.provider.call{value: penalty}("");
            require(pSuccess, "Penalty transfer failed");
            
            (bool rSuccess, ) = payable(msg.sender).call{value: refund}("");
            require(rSuccess, "Refund transfer failed");
            
            emit CheckedOutWithPenalty(_spotId, msg.sender, penalty, refund);
        }
    }

    function isSpotAvailable(uint256 _spotId) external view returns (bool) {
        return parkingSpots[_spotId].isActive && !activeReservations[_spotId].isOccupied;
    }
}
