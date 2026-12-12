package com.spendwise.service;

import com.spendwise.service.impl.AnalyticsServiceImpl;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RunwayForecastTest {

    @Test
    void steadyDailySpendingPredictsSameBurnRate() {
        List<Double> steady = List.of(200.0, 200.0, 200.0, 200.0, 200.0);
        double burn = AnalyticsServiceImpl.computeForecastDailyBurn(steady);
        assertThat(burn).isBetween(199.0, 201.0);
    }

    @Test
    void increasingSpendingTrendWeightsRecentDaysHigher() {
        List<Double> rising = List.of(100.0, 200.0, 300.0, 400.0, 500.0);
        double burn = AnalyticsServiceImpl.computeForecastDailyBurn(rising);
        assertThat(burn).isGreaterThan(350.0);
    }

    @Test
    void emptySeriesReturnsZeroBurn() {
        assertThat(AnalyticsServiceImpl.computeForecastDailyBurn(List.of())).isZero();
    }
}
