package nexora_backend.application.usecase;

import nexora_backend.domain.model.ConciliacionRegistrada;
import nexora_backend.domain.model.EstadoConciliacion;
import nexora_backend.domain.model.MedioPago;
import nexora_backend.domain.model.ResultadoConciliacion;
import nexora_backend.domain.repository.ConciliacionRepository;
import nexora_backend.domain.repository.MedioPagoRepository;
import nexora_backend.domain.service.MotorConciliacion;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConciliarVentaUseCaseTest {

    // Repositorios falsos (mocks): no usan PostgreSQL
    @Mock
    private MedioPagoRepository mediosPago;

    @Mock
    private ConciliacionRepository conciliaciones;

    private ConciliarVentaUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new ConciliarVentaUseCase(new MotorConciliacion(), mediosPago, conciliaciones);
    }

    @Test
    @DisplayName("Usa las tarifas del medio de pago y guarda el resultado")
    void usaTarifasDelMedioYGuardaResultado() {
        // Preparar: el mock devuelve el datafono con 3 % y 0,4 %
        when(mediosPago.buscarPorCodigo("DATAFONO")).thenReturn(Optional.of(
                new MedioPago("DATAFONO", "Datafono", new BigDecimal("0.03"), new BigDecimal("0.004"))));
        when(conciliaciones.guardar(eq("DATAFONO"), any(ResultadoConciliacion.class)))
                .thenAnswer(inv -> new ConciliacionRegistrada(1L, "DATAFONO", LocalDateTime.now(), inv.getArgument(1)));

        // Ejecutar
        ConciliacionRegistrada registro = useCase.conciliarYGuardar(
                new BigDecimal("250000"), new BigDecimal("241500"), "DATAFONO");

        // Verificar
        assertEquals(new BigDecimal("7500.00"), registro.resultado().comision());
        assertEquals(EstadoConciliacion.DIFERENCIA_EXPLICADA, registro.resultado().estado());
        verify(conciliaciones).guardar(eq("DATAFONO"), any(ResultadoConciliacion.class));
    }

    @Test
    @DisplayName("Si el medio de pago no existe, lanza error y no guarda nada")
    void medioInexistenteNoGuarda() {
        when(mediosPago.buscarPorCodigo("BITCOIN")).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () ->
                useCase.conciliarYGuardar(new BigDecimal("1000"), new BigDecimal("1000"), "BITCOIN"));

        verify(conciliaciones, never()).guardar(any(), any());
    }
}